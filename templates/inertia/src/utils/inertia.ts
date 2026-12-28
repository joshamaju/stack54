import type { RootView } from "@hono/inertia";
import type { Page } from "@inertiajs/core";
import { createInertiaApp } from "@inertiajs/svelte";
import type { MiddlewareHandler } from "hono";
import { renderToString } from "stack54/render/static";
import type { TemplateModule } from "stack54/types";
import { render } from "svelte/server";
import type { z } from "zod";

const components = import.meta.glob<TemplateModule>("../views/**/*.svelte", {
  eager: true,
});

export const resolve = (name: string) => {
  const component = components[`../views/${name}.svelte`];

  if (!component) {
    throw new Error(`Inertia page not found: ${name}`);
  }

  return component;
};

export const rootView: RootView = async (page) => {
  const renderApp = await createInertiaApp({ resolve });

  if (!renderApp) {
    throw new Error("Failed to initialize Inertia SSR");
  }

  const target = await renderApp(page as Page, render);

  const root = resolve("root").default;

  return renderToString(root, target ?? {});
};

export const precognize = <T extends z.ZodObject<any>>(
  schema: T,
): MiddlewareHandler => {
  return async (c, next) => {
    const isPrecognition = c.req.header("Precognition") === "true";
    c.header("Vary", "Precognition");

    if (!isPrecognition) {
      return next();
    }

    c.header("Precognition", "true");
    const body = await c.req.json().catch(() => ({}));
    const validateOnly = c.req.header("Precognition-Validate-Only")?.split(",");

    const result = schema.safeParse(body);

    if (!result.success) {
      const formattedErrors: Record<string, string> = {};

      for (const issue of result.error.issues) {
        const field = String(issue.path[0]);
        // Only return errors for the specific fields requested by Inertia
        if (!validateOnly || validateOnly.includes(field)) {
          formattedErrors[field] = issue.message;
        }
      }

      if (Object.keys(formattedErrors).length > 0) {
        return c.json({ errors: formattedErrors }, 422);
      }
    }

    // Validation passed; halt execution before hitting the route handler
    c.header("Precognition-Success", "true");
    return c.body(null, 204);
  };
};
