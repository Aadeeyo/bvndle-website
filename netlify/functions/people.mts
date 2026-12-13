// Accounts for the copy editor.
//
//   GET    /api/me                    who is signed in
//   POST   /api/me/password           change your own password { current, next }
//   GET    /api/people                everyone (owners only)
//   POST   /api/people                add someone { username, name, role } -> temporary password
//   PATCH  /api/people/:username      { name?, role?, resetPassword? } (owners only)
//   DELETE /api/people/:username      remove someone (owners only)
//
// New people and password resets get a temporary password, shown once to the
// owner; the person must choose their own when they first sign in.
import type { Config } from "@netlify/functions";
import {
  ADMIN_USER, type Role, type User, checkUserPassword, cleanName, cleanUsername, getUser, hashPassword,
  issueToken, json, passwordProblem, publicUser, tempPassword, users, validUsername, verify,
} from "../lib/auth.mts";

const ROLES: Role[] = ["owner", "editor"];

export default async (req: Request) => {
  const me = await verify(req);
  if (!me) return json({ error: "Please sign in again." }, 401);
  const path = new URL(req.url).pathname.replace(/\/+$/, "");
  const body = ["POST", "PATCH"].includes(req.method) ? await req.json().catch(() => null) : null;

  try {
    if (path === "/api/me" && req.method === "GET") return json(me);

    if (path === "/api/me/password" && req.method === "POST") {
      if (me.username === ADMIN_USER) {
        return json({ error: "The admin password is set in Netlify (ADMIN_PASSWORD). Change it there." }, 400);
      }
      const user = await getUser(me.username);
      if (!user) return json({ error: "Please sign in again." }, 401);
      if (!(await checkUserPassword(user, body?.current))) return json({ error: "Your current password is not right." }, 400);
      const problem = passwordProblem(body?.next);
      if (problem) return json({ error: problem }, 400);
      if (body.next === body.current) return json({ error: "Choose a password different from the temporary one." }, 400);
      Object.assign(user, await hashPassword(body.next), { mustChange: false, sv: user.sv + 1 });
      await users().setJSON(user.username, user);
      return json({ ...issueToken(user.username, user.sv), user: { username: user.username, name: user.name, role: user.role, mustChange: false } });
    }

    if (!path.startsWith("/api/people")) return json({ error: "Not found" }, 404);
    if (me.role !== "owner" || me.mustChange) return json({ error: "Only owners can manage people." }, 403);
    const store = users();

    if (path === "/api/people" && req.method === "GET") {
      const { blobs } = await store.list();
      const list = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean) as User[];
      list.sort((a, b) => a.name.localeCompare(b.name));
      return json(list.map(publicUser));
    }

    if (path === "/api/people" && req.method === "POST") {
      const username = cleanUsername(body?.username);
      const name = cleanName(body?.name);
      const role = ROLES.includes(body?.role) ? (body.role as Role) : "editor";
      if (!validUsername(username)) {
        return json({ error: "Usernames are 2 to 32 lowercase letters, numbers, dots, dashes or underscores, and can't be “admin”." }, 400);
      }
      if (!name) return json({ error: "Enter their name." }, 400);
      const password = tempPassword();
      const user: User = {
        username, name, role, ...(await hashPassword(password)), sv: 1, mustChange: true,
        createdAt: new Date().toISOString(), createdBy: me.name,
      };
      const res = await store.setJSON(username, user, { onlyIfNew: true });
      if (!res.modified) return json({ error: `The username “${username}” is taken.` }, 409);
      return json({ user: publicUser(user), password });
    }

    const m = path.match(/^\/api\/people\/([^/]+)$/);
    const target = m ? await getUser(cleanUsername(decodeURIComponent(m[1]))) : null;
    if (!target) return json({ error: "That person doesn't exist." }, 404);

    if (req.method === "DELETE") {
      if (target.username === me.username) return json({ error: "You can't remove yourself. Ask another owner." }, 400);
      await store.delete(target.username);
      return json({ ok: true });
    }

    if (req.method === "PATCH") {
      let password: string | undefined;
      if (body?.name !== undefined) {
        const name = cleanName(body.name);
        if (!name) return json({ error: "Enter their name." }, 400);
        target.name = name;
      }
      if (body?.role !== undefined && body.role !== target.role) {
        if (!ROLES.includes(body.role)) return json({ error: "Bad role" }, 400);
        if (target.username === me.username) return json({ error: "You can't change your own role." }, 400);
        target.role = body.role;
        target.sv++; // sign them out so the new role applies
      }
      if (body?.resetPassword) {
        password = tempPassword();
        Object.assign(target, await hashPassword(password), { mustChange: true });
        target.sv++;
      }
      await store.setJSON(target.username, target);
      return json({ user: publicUser(target), ...(password ? { password } : {}) });
    }
  } catch (err) {
    console.error(err);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
  return json({ error: "Not found" }, 404);
};

export const config: Config = {
  path: ["/api/me", "/api/me/password", "/api/people", "/api/people/:username"],
};
