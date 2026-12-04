import fs from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { query } from "./index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const sql = fs.readFileSync(join(__dirname, "schema.sql"), "utf8");
  await query(sql);
  console.log("Migration complete");
  process.exit(0);
}

migrate().catch((err) => {
  console.error("Migration failed", err);
  process.exit(1);
});
