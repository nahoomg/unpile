import { mount } from "svelte";
import { registerSW } from "virtual:pwa-register";
import App from "./App.svelte";
import { setUpdateHandler } from "./lib/ui.svelte.ts";
import "./styles/tokens.css";
import "./styles/app.css";

const target = document.getElementById("app");
if (target === null) throw new Error("Missing #app");
mount(App, { target });

if ("serviceWorker" in navigator) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      setUpdateHandler(() => {
        void updateSW(true);
      });
    },
  });
}
