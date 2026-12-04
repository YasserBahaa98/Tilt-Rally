import { ThreeRemote } from 'remote-three';

const remote = new ThreeRemote({
  server: import.meta.env.VITE_SERVER ?? 'ws://localhost:8787',
  controller: import.meta.env.VITE_CONTROLLER ?? 'http://localhost:5174/',
});
document.getElementById('ui')!.append(remote.qr());
