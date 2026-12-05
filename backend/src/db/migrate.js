import "dotenv/config";
import fs from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { query } from "./index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export async function runMigrations() {
  const schema = fs.readFileSync(join(__dirname, "schema.sql"), "utf8");
  await query(schema);

  const migrationsDir = join(__dirname, "migrations");
  if (fs.existsSync(migrationsDir)) {
    const migFiles = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
    for (const file of migFiles) {
      const sql = fs.readFileSync(join(migrationsDir, file), "utf8");
      await query(sql);
      console.log(`Migration applied: ${file}`);
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  runMigrations()
    .then(() => {
      console.log("All migrations complete");
      process.exit(0);
    })
    .catch((err) => {
      console.error("Migration failed", err);
      process.exit(1);
    });
}
