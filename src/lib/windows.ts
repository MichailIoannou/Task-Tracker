import { emitTo } from '@tauri-apps/api/event';
import { WebviewWindow } from '@tauri-apps/api/webviewWindow';

export async function focusMain() {
	const main = await WebviewWindow.getByLabel('main');
	await main?.unminimize();
	await main?.setFocus();
}

export async function openTaskInMain(taskId: string) {
	await emitTo('main', 'open-task', taskId);
	await focusMain();
}

/** Two short tones, no audio files. */
export function beep() {
	const ctx = new AudioContext();
	const gain = ctx.createGain();
	gain.gain.value = 0.15;
	gain.connect(ctx.destination);
	[660, 880].forEach((freq, i) => {
		const osc = ctx.createOscillator();
		osc.frequency.value = freq;
		osc.connect(gain);
		osc.start(ctx.currentTime + i * 0.2);
		osc.stop(ctx.currentTime + i * 0.2 + 0.2);
	});
	setTimeout(() => ctx.close(), 500);
}
