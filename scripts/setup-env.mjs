import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
try {
  writeFileSync(
    new URL("../.env", import.meta.url),
    `POSTGRES_PASSWORD=${randomBytes(24).toString("hex")}\nJWT_SECRET=${randomBytes(48).toString("hex")}\nHTTP_PORT=3000\nCORS_ORIGIN=http://localhost,https://localhost,capacitor://localhost\n`,
    { flag: "wx", mode: 0o600 },
  );
  console.log(".env created");
} catch (e) {
  if (e.code === "EEXIST") console.log(".env already exists");
  else throw e;
}
