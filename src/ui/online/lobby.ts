/**
 * Online lobby: server address, time control, search/cancel status.
 * The actual connection/matchmaking lives in main.ts via the online client.
 */

import { TIME_CONTROLS } from '../../shared/protocol';
import type { TimeControlId } from '../../shared/protocol';

export interface OnlineLobbyOptions {
  readonly defaultServerUrl: string;
  readonly onFind: (timeControl: TimeControlId, serverUrl: string) => void;
  readonly onCancel: () => void;
  readonly onClose: () => void;
}

export interface OnlineLobby {
  readonly element: HTMLElement;
  show(): void;
  hide(): void;
  isOpen(): boolean;
  setStatus(text: string, tone?: 'info' | 'error'): void;
  setSearching(searching: boolean): void;
}

export function createOnlineLobby(options: OnlineLobbyOptions): OnlineLobby {
  const overlay = document.createElement('div');
  overlay.className = 'online-lobby';
  overlay.hidden = true;

  const card = document.createElement('div');
  card.className = 'online-card';

  const title = document.createElement('div');
  title.className = 'online-title';
  title.textContent = '🌐 Play online';

  const sub = document.createElement('div');
  sub.className = 'online-sub';
  sub.textContent = 'Guest sign-in · Elo 800 to start';

  const serverLabel = document.createElement('label');
  serverLabel.className = 'online-field';
  const serverText = document.createElement('span');
  serverText.textContent = 'Server';
  const serverInput = document.createElement('input');
  serverInput.type = 'url';
  serverInput.className = 'online-input';
  serverInput.value = options.defaultServerUrl;
  serverInput.spellcheck = false;
  serverLabel.append(serverText, serverInput);

  const timeLabel = document.createElement('label');
  timeLabel.className = 'online-field';
  const timeText = document.createElement('span');
  timeText.textContent = 'Time control';
  const timeSelect = document.createElement('select');
  timeSelect.className = 'online-select';
  for (const control of Object.values(TIME_CONTROLS)) {
    const option = document.createElement('option');
    option.value = control.id;
    option.textContent = control.label;
    timeSelect.append(option);
  }
  timeLabel.append(timeText, timeSelect);

  const status = document.createElement('div');
  status.className = 'online-status';

  const actions = document.createElement('div');
  actions.className = 'online-actions';
  const findBtn = document.createElement('button');
  findBtn.type = 'button';
  findBtn.className = 'online-btn online-btn-primary';
  findBtn.textContent = '🔍 Find opponent';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'online-btn';
  cancelBtn.textContent = '✕ Cancel search';
  cancelBtn.hidden = true;
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'online-btn';
  backBtn.textContent = '← Back';
  actions.append(findBtn, cancelBtn, backBtn);

  card.append(title, sub, serverLabel, timeLabel, status, actions);
  overlay.append(card);
  document.body.append(overlay);

  function setStatus(text: string, tone: 'info' | 'error' = 'info'): void {
    status.textContent = text;
    status.classList.toggle('is-error', tone === 'error');
  }

  function setSearching(searching: boolean): void {
    findBtn.hidden = searching;
    cancelBtn.hidden = !searching;
    serverInput.disabled = searching;
    timeSelect.disabled = searching;
    backBtn.disabled = false;
  }

  findBtn.addEventListener('click', () => {
    const serverUrl = serverInput.value.trim().replace(/\/$/, '');
    if (!serverUrl) {
      setStatus('Enter the server address', 'error');
      return;
    }
    try {
      window.localStorage.setItem('kingdoms.serverUrl', serverUrl);
    } catch {
      /* storage unavailable */
    }
    options.onFind(timeSelect.value as TimeControlId, serverUrl);
  });

  cancelBtn.addEventListener('click', () => {
    options.onCancel();
    setSearching(false);
    setStatus('Search cancelled');
  });

  backBtn.addEventListener('click', () => {
    options.onClose();
    hide();
  });

  function show(): void {
    overlay.hidden = false;
  }

  function hide(): void {
    overlay.hidden = true;
  }

  return {
    element: overlay,
    show,
    hide,
    isOpen: () => !overlay.hidden,
    setStatus,
    setSearching,
  };
}
