import { createInertiaApp, type ResolvedComponent } from "@inertiajs/svelte";

const components = import.meta.glob<ResolvedComponent>("./**/*.svelte");

export const resolve = async (name: string) => {
  const component = await components[`./${name}.svelte`]?.();

  if (!component) {
    throw new Error(`Inertia page not found: ${name}`);
  }

  return component;
};

createInertiaApp({ resolve });
