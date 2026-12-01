// Sets the role of an existing account.
// Register on the site first, then run one of:
//   npm run make-admin -- you@example.com            makes the account an ADMIN
//   npm run make-admin -- you@example.com STAFF      can read enquiries, not manage everything
//   npm run make-admin -- you@example.com STUDENT    takes admin rights away again
import 'dotenv/config'
import { db } from '../db.js'
import { utcText } from '../lib/time.js'

const ROLES = ['ADMIN', 'STAFF', 'STUDENT']
const email = process.argv[2]?.trim().toLowerCase()
const role = (process.argv[3] ?? 'ADMIN').toUpperCase()

try {
  if (!email) throw new Error('Usage: npm run make-admin -- you@example.com [ADMIN|STAFF|STUDENT]')
  if (!ROLES.includes(role)) throw new Error(`Role must be one of: ${ROLES.join(', ')}`)
  const user = await db.orm.public.User.where({ email }).first()
  if (!user) throw new Error(`No account with the email ${email}. Register on the site first.`)
  await db.orm.public.User.where({ id: user.id }).update({ role, updatedAt: utcText() })
  console.log(`${email} is now ${role}.`)
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
} finally {
  await db.close()
}