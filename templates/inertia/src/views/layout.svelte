<script>
  import { Link } from "@inertiajs/svelte";
  const { children } = $props();
</script>

<div class="app">
  <header>
    <nav>
      <Link href="/">Home</Link>
      {" | "}
      <Link href="/users">Users</Link>
    </nav>
  </header>
  <main>
    {@render children?.()}
  </main>
</div>

<style>
  header {
    margin-bottom: 24px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }

  nav {
    gap: 16px;
    display: flex;
    font-weight: 600;
  }

  main {
    display: block;
  }
</style>
