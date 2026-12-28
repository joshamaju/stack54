<script lang="ts">
  import Layout from "../layout.svelte";
  import { Link } from "@inertiajs/svelte";
  const { users } = $props();
</script>

<svelte:head>
  <title>Users</title>
</svelte:head>

<Layout>
  <h1>Users</h1>
  <p>
    <Link href="/users/new">+ New user</Link>
  </p>
  <ul>
    {#each users as user}
      <li>
        <Link href="/users/{user.id}">{user.name}</Link> &lt;{user.email}&gt;
      </li>
    {/each}
  </ul>
</Layout>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  ul li {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
