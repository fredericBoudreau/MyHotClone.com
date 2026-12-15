import { getSql } from './src/lib/db.ts';
const sql = await getSql();
await sql.query('delete from direct_message');
console.log('All conversations deleted');
