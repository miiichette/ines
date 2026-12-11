import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import './styles/global.css';
import { mount } from 'svelte';
import { registerSW } from 'virtual:pwa-register';
import App from './App.svelte';
import { app } from './lib/app.svelte';

const updateSW = registerSW({ onNeedRefresh: () => { app.updateReady = true; } });
app.applyUpdate = () => void updateSW(true);
void app.init();
mount(App, { target: document.getElementById('app')! });
