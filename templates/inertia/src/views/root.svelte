<script lang="ts">
  import Document from "./components/document.svelte";
  const { head, body }: { head: string[]; body: string } = $props();
</script>

<svelte:head>
  {@html head.join("\n")}
  <script type="module" src="./client.ts"></script>
</svelte:head>

<Document>
  {#snippet children()}
    {@html body}
  {/snippet}
</Document>

<style>
  :global(.app) {
    padding: 24px;
    margin: 0 auto;
    max-width: 720px;
  }
</style>
