<script lang="ts">
  import Layout from "./layout.svelte";
  const { message } = $props();
</script>

<svelte:head>
  <title>Home</title>
</svelte:head>

<Layout>
  <h1>{message}</h1>
</Layout>
