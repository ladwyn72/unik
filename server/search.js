export function makeSearch(db, url) {
  const index = "unik-messages";
  const endpoint = url?.replace(/\/$/, "");
  async function request(route, options = {}) {
    const res = await fetch(endpoint + route, {
      ...options,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw Error("Search service unavailable: " + res.status);
    return res.json();
  }
  let running = false;
  async function sync() {
    if (!endpoint || running) return;
    running = true;
    try {
      const { rows } = await db.query(
        "SELECT m.*,u.username,c.name AS channel_name FROM messages m JOIN users u ON u.id=m.user_id JOIN channels c ON c.id=m.channel_id WHERE NOT m.search_indexed ORDER BY m.id LIMIT 200",
      );
      if (!rows.length) return;
      const bulk =
        rows
          .flatMap((m) => [
            JSON.stringify({ index: { _index: index, _id: m.id } }),
            JSON.stringify({ ...m, id: Number(m.id) }),
          ])
          .join("\n") + "\n";
      const data = await request("/_bulk?refresh=wait_for", {
        method: "POST",
        headers: { "Content-Type": "application/x-ndjson" },
        body: bulk,
      });
      const success = rows
        .filter((_, i) => data.items[i].index.status < 300)
        .map((m) => m.id);
      if (success.length)
        await db.query(
          "UPDATE messages SET search_indexed=true WHERE id=ANY($1::bigint[])",
          [success],
        );
    } catch (e) {
      console.warn("Search indexing postponed:", e.message);
    } finally {
      running = false;
    }
  }
  if (endpoint) {
    setInterval(sync, 2000).unref();
  }
  return async (q) => {
    if (endpoint)
      try {
        const data = await request("/" + index + "/_search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            size: 50,
            query: { match: { body: { query: q, operator: "and" } } },
            sort: [{ id: "desc" }],
          }),
        });
        return data.hits.hits.map((h) => ({
          ...h._source,
          id: String(h._source.id),
        }));
      } catch {
        /* PostgreSQL remains available if the search engine is offline. */
      }
    const { rows } = await db.query(
      "SELECT m.*,u.username,c.name AS channel_name FROM messages m JOIN users u ON u.id=m.user_id JOIN channels c ON c.id=m.channel_id WHERE to_tsvector('simple',m.body) @@ plainto_tsquery('simple',$1) ORDER BY m.id DESC LIMIT 50",
      [q],
    );
    return rows;
  };
}
