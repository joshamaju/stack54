<script lang="ts">
  import { Link, useForm } from "@inertiajs/svelte";
  import Layout from "../layout.svelte";

  const { values, errors } = $props();

  const form = useForm("post", "/users", {
    name: values?.name ?? "",
    email: values?.email ?? "",
    bio: values?.bio ?? "",
  }).withPrecognition("post", "/users");

  const fieldErrors = $derived(form.errors ?? errors);
</script>

<svelte:head>
  <title>New user</title>
</svelte:head>

<Layout>
  <p>
    <Link href="/users">← Back to users</Link>
  </p>
  <h1>New user</h1>
  <form
    onsubmit={(e) => {
      e.preventDefault();
      form.submit();
    }}
  >
    <div>
      <label for="name">Name</label>
      <input id="name" type="text" name="name" bind:value={form.name} />
      {#if fieldErrors.name}
        <p class="error">{fieldErrors.name}</p>
      {/if}
    </div>
    <div>
      <label for="email">Email</label>
      <input
        id="email"
        type="email"
        name="email"
        bind:value={form.email}
        onchange={() => form.validate("email")}
      />
      {#if fieldErrors.email}
        <p class="error">{fieldErrors.email}</p>
      {/if}
    </div>
    <div>
      <label for="bio">Bio</label>
      <textarea id="bio" name="bio" bind:value={form.bio}></textarea>
      {#if fieldErrors.bio}
        <p class="error">{fieldErrors.bio}</p>
      {/if}
    </div>
    <button type="submit" disabled={form.processing}> Create </button>
  </form>
</Layout>

<style>
  form {
    gap: 16px;
    display: flex;
    max-width: 480px;
    flex-direction: column;
  }

  form > div {
    gap: 4px;
    display: flex;
    flex-direction: column;
  }

  label {
    font-size: 14px;
    font-weight: 600;
  }

  input,
  textarea {
    font: inherit;
    padding: 8px 10px;
    background: #fff;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  input:focus,
  textarea:focus {
    outline-offset: -1px;
    border-color: var(--accent);
    outline: 2px solid var(--accent);
  }

  textarea {
    min-height: 96px;
    resize: vertical;
  }

  button {
    border: none;
    font: inherit;
    cursor: pointer;
    font-weight: 600;
    padding: 8px 16px;
    align-self: flex-start;
    color: var(--accent-fg);
    background: var(--accent);
    border-radius: var(--radius);
  }

  button:hover:not(:disabled) {
    filter: brightness(1.05);
  }

  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .error {
    margin: 0;
    font-size: 14px;
    color: var(--error);
  }
</style>
