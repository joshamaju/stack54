<script lang="ts">
  import { Link } from "@inertiajs/svelte";
  import Layout from "../layout.svelte";
  const { user } = $props();
</script>

<svelte:head>
  <title>{user.name}</title>
</svelte:head>

<Layout>
  <p>
    <Link href="/users">← Back to users</Link>
  </p>
  <h1>{user.name}</h1>
  <dl>
    <dt>Email</dt>
    <dd>{user.email}</dd>
    <dt>Bio</dt>
    <dd>{user.bio}</dd>
  </dl>
</Layout>

<style>
  dl {
    display: grid;
    gap: 8px 16px;
    margin: 16px 0;
    grid-template-columns: 100px 1fr;
  }

  dt {
    font-weight: 600;
    color: var(--muted);
  }

  dd {
    margin: 0;
  }
</style>
