import { mount } from "svelte";
import { registerSW } from "virtual:pwa-register";
import App from "./App.svelte";
import "./styles/tokens.css";
import "./styles/app.css";

const target = document.getElementById("app");
if (target === null) throw new Error("Missing #app");
mount(App, { target });

if ("serviceWorker" in navigator) {
  registerSW({ immediate: true });
}
