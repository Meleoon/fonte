import { render } from 'preact';
import { App } from './App.jsx';
import { unlockAudio } from './ui.jsx';
import './style.css';
import './themes.css';
import { applyLook } from './theme.js';

applyLook();

navigator.storage?.persist?.(); // demande à Safari de ne pas effacer les données
document.addEventListener('pointerdown', unlockAudio, { passive: true });
render(<App />, document.getElementById('app'));
