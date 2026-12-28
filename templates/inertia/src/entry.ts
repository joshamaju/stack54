import { inertia } from "@hono/inertia";
import { Hono } from "hono";
import { z } from "zod";
import { createUser, findUser, listUsers } from "./data";
import { precognize, rootView } from "./utils/inertia";

const userInput = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.email("Invalid email"),
  bio: z
    .string()
    .max(200, "Bio must be 200 characters or less")
    .optional()
    .default(""),
});

const app = new Hono();

app.use(inertia({ version: "1", rootView }));

const routes = app
  .get("/", (c) => c.render("home", { message: "Hono x Inertia" }))
  .get("/users", (c) => c.render("users/index", { users: listUsers() }))
  .get("/users/new", (c) =>
    c.render("users/new", {
      values: { name: "", email: "", bio: "" },
      errors: {} as Record<string, string>,
    }),
  )
  .get("/users/:id{[0-9]+}", (c) => {
    const id = Number(c.req.param("id"));
    const user = findUser(id);
    if (!user) return c.notFound();
    return c.render("users/show", { user });
  })
  .post("/users", precognize(userInput), async (c) => {
    const body = await c.req.json();
    const result = userInput.safeParse(body);

    if (!result.success) {
      const fieldErrors = z.flattenError(result.error).fieldErrors;
      const errors: Record<string, string> = {};

      for (const [key, messages] of Object.entries(fieldErrors)) {
        if (messages && messages.length > 0) errors[key] = messages[0]!;
      }

      const raw = (result as { data?: Record<string, unknown> }).data ?? {};

      return c.render("users/new", {
        errors,
        values: {
          name: typeof raw.name === "string" ? raw.name : "",
          email: typeof raw.email === "string" ? raw.email : "",
          bio: typeof raw.bio === "string" ? raw.bio : "",
        },
      });
    }

    const input = result.data;
    const user = createUser(input);
    return c.redirect(`/users/${user.id}`, 303);
  });

export default routes;
