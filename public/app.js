// ==========================================================================
// APP FRONTEND CONTROLLER (Apple Music Downloader Client-side Engine)
// ==========================================================================

// Global state
let loadedTracks = [];
let isDownloading = false;
let eventSource = null;

// DOM Elements
const elUrlInput = document.getElementById('playlist-url');
const elBtnLoad = document.getElementById('btn-load');
const elBtnOpenFolder = document.getElementById('btn-open-folder');
const elDownloadsPathLabel = document.getElementById('downloads-path-label');
const elToast = document.getElementById('toast');
const elToastMessage = document.getElementById('toast-message');
const elLoadingOverlay = document.getElementById('loading-overlay');
const elLoadingText = document.getElementById('loading-text');

// Playlist Metadata
const elPlaylistMetaCard = document.getElementById('playlist-metadata-card');
const elMetaCover = document.getElementById('meta-playlist-cover');
const elMetaName = document.getElementById('meta-playlist-name');
const elMetaAuthor = document.getElementById('meta-playlist-author');
const elMetaStats = document.getElementById('meta-playlist-stats');
const elBtnDownloadAll = document.getElementById('btn-download-all');
const elBtnStop = document.getElementById('btn-stop');

// Queue Progress
const elQueueProgressContainer = document.getElementById('queue-progress-container');
const elQueueProgressText = document.getElementById('queue-progress-text');
const elQueueProgressNumbers = document.getElementById('queue-progress-numbers');
const elQueueProgressBar = document.getElementById('queue-progress-bar');

// Tracks Table
const elTracksListBody = document.getElementById('tracks-list-body');
const elTotalTracksCount = document.getElementById('total-tracks-count');

// ==========================================================================
// SETUP & INITIALIZATION
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
  fetchFolderPath();
  setupEventListeners();
  setupSSE();
});

// Get downloads folder path from server
async function fetchFolderPath() {
  try {
    const res = await fetch('/api/folder-path');
    const data = await res.json();
    if (data.path) {
      elDownloadsPathLabel.textContent = data.path;
    }
  } catch (err) {
    console.error('Failed to fetch folder path:', err);
    elDownloadsPathLabel.textContent = 'downloads/';
  }
}

function setupEventListeners() {
  // Load playlist button
  elBtnLoad.addEventListener('click', loadPlaylist);

  // Enter key in input field
  elUrlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      loadPlaylist();
    }
  });

  // Open downloads folder button
  elBtnOpenFolder.addEventListener('click', openDownloadsFolder);

  // Download all button
  elBtnDownloadAll.addEventListener('click', startQueueDownloads);

  // Stop queue downloads button
  elBtnStop.addEventListener('click', stopQueueDownloads);
}

// ==========================================================================
// BUSINESS LOGIC: LOAD PLAYLIST
// ==========================================================================

async function loadPlaylist() {
  const url = elUrlInput.value.trim();
  if (!url) {
    showToast('Por favor, ingresa una URL válida de Apple Music.');
    return;
  }

  if (isDownloading) {
    showToast('No puedes cargar otra playlist mientras hay descargas activas.');
    return;
  }

  showLoading('Analizando la playlist de Apple Music...');

  try {
    const response = await fetch('/api/load-playlist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });

    const data = await response.json();
    hideLoading();

    if (!response.ok || !data.success) {
      showToast(data.error || 'Error al cargar la playlist');
      return;
    }

    // Update State
    loadedTracks = data.tracks;

    // Update Metadata Card UI
    elMetaName.textContent = data.playlistName;
    elMetaAuthor.textContent = `Creador: ${data.curator}`;
    elMetaStats.textContent = `${data.trackCount} canciones disponibles`;

    // Use first song cover art as playlist cover if available
    if (loadedTracks.length > 0 && loadedTracks[0].artwork) {
      elMetaCover.src = loadedTracks[0].artwork;
    } else {
      elMetaCover.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="%231f1e2e"/><path d="M50 30v40M30 50h40" stroke="%23ff0844" stroke-width="4" stroke-linecap="round"/></svg>';
    }

    elPlaylistMetaCard.classList.remove('hidden');
    elQueueProgressContainer.classList.add('hidden'); // Hide progress if showing from previous playlist        

    // Render Tracks
    renderTracks(loadedTracks);
    showToast(`Se cargaron ${data.trackCount} canciones con éxito!`);

  } catch (err) {
    hideLoading();
    console.error('Error in loadPlaylist:', err);
    showToast(`Error de conexión con el servidor: ${err.message}`);
  }
}

function renderTracks(tracks) {
  elTracksListBody.innerHTML = '';
  elTotalTracksCount.textContent = `${tracks.length} cargadas`;

  if (tracks.length === 0) {
    elTracksListBody.innerHTML = `
      <tr class="empty-state-row">
        <td colspan="5" class="empty-state-cell">
          <div class="empty-state">
            <svg class="empty-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><path d="M8 12h8"></path></svg>
            <p>Esta playlist no contiene canciones descargables.</p>
          </div>
        </td>
      </tr>
    `;
    return;
  }

  tracks.forEach((track, index) => {
    const row = document.createElement('tr');
    row.id = `track-row-${index}`;

    // Format duration
    const min = Math.floor(track.duration / 60);
    const sec = track.duration % 60;
    const durationFormatted = `${min}:${sec.toString().padStart(2, '0')}`;

    row.innerHTML = `
      <td class="col-num">${index + 1}</td>
      <td class="col-info">
        <div class="song-cell-info">
          <img src="${track.artwork || 'data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'50\' height=\'50\' viewBox=\'0 0 50 50\'><rect width=\'50\' height=\'50\' fill=\'%231f1e2e\'/></svg>'}" alt="Cover" class="song-art" onerror="this.src='data:image/svg+xml;utf8,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'50\' height=\'50\' viewBox=\'0 0 50 50\'><rect width=\'50\' height=\'50\' fill=\'%231f1e2e\'/></svg>'">     
          <div class="song-meta">
            <span class="song-title">${escapeHtml(track.title)}</span>
            <span class="song-artist">${escapeHtml(track.artist)}</span>
          </div>
        </div>
      </td>
      <td class="col-album">${escapeHtml(track.album)}</td>
      <td class="col-duration">${durationFormatted}</td>
      <td class="col-status">
        <div class="status-pill-container" id="status-container-${index}">
          <span class="status-pill status-pending" id="status-pill-${index}">
            <span class="status-indicator-dot"></span>
            <span id="status-text-${index}">Pendiente</span>
          </span>
          <div class="track-mini-progress hidden" id="progress-container-${index}">
            <div class="track-mini-fill" id="progress-bar-${index}" style="width: 0%;"></div>
          </div>
        </div>
      </td>
    `;

    elTracksListBody.appendChild(row);
  });
}

// ==========================================================================
// SSE EVENT COMMUNICATION (Real-time updates)
// ==========================================================================

function setupSSE() {
  if (eventSource) {
    eventSource.close();
  }

  eventSource = new EventSource('/api/events');

  eventSource.addEventListener('connected', (e) => {
    console.log('[SSE] Connection active.');
  });

  eventSource.addEventListener('queue-start', (e) => {
    const data = JSON.parse(e.data);
    isDownloading = true;

    // Toggle controls
    elBtnDownloadAll.classList.add('hidden');
    elBtnStop.classList.remove('hidden');

    // Reset and show progress bar
    elQueueProgressContainer.classList.remove('hidden');
    elQueueProgressText.textContent = 'Iniciando descarga automatizada de la cola...';
    elQueueProgressNumbers.textContent = `0 / ${data.total} completadas`;
    elQueueProgressBar.style.width = '0%';
  });

  eventSource.addEventListener('progress', (e) => {
    const data = JSON.parse(e.data);
    updateTrackStatusUI(data.index, data.status, data.statusText, data.percent, data.filename);
  });

  eventSource.addEventListener('queue-stats', (e) => {
    const data = JSON.parse(e.data);
    elQueueProgressNumbers.textContent = `${data.completed} / ${data.total} completadas`;

    const progressPercent = ((data.completed / data.total) * 100).toFixed(1);
    elQueueProgressBar.style.width = `${progressPercent}%`;
    elQueueProgressText.textContent = `Descargando canciones. Errores: ${data.failed}`;
  });

  eventSource.addEventListener('queue-complete', (e) => {
    const data = JSON.parse(e.data);
    isDownloading = false;

    // Toggle controls
    elBtnDownloadAll.classList.remove('hidden');
    elBtnStop.classList.add('hidden');

    elQueueProgressText.textContent = 'Descargas completadas.';
    elQueueProgressBar.style.width = '100%';

    showToast(`Proceso finalizado! ${data.completed} descargadas con éxito. ${data.failed} fallidas.`);        
  });

  eventSource.addEventListener('queue-stopped', (e) => {
    isDownloading = false;

    // Toggle controls
    elBtnDownloadAll.classList.remove('hidden');
    elBtnStop.classList.add('hidden');

    elQueueProgressText.textContent = 'Descargas canceladas por el usuario.';
    showToast('Proceso de descarga cancelado.');

    // Reset active row visual styles
    document.querySelectorAll('.row-active').forEach(row => {
      row.classList.remove('row-active');
    });
  });

  eventSource.onerror = (err) => {
    console.error('[SSE] Connection error:', err);
    // Silent reconnect is handled automatically by browser, but we can update text if active
    if (isDownloading) {
      elQueueProgressText.textContent = 'Reconectando con el motor de descargas...';
    }
  };
}

// Update the visual status of a single track row
function updateTrackStatusUI(index, status, statusText, percent, filename) {
  const row = document.getElementById(`track-row-${index}`);
  const pill = document.getElementById(`status-pill-${index}`);
  const text = document.getElementById(`status-text-${index}`);
  const progressContainer = document.getElementById(`progress-container-${index}`);
  const progressBar = document.getElementById(`progress-bar-${index}`);

  if (!row || !pill || !text) return;

  // Clean classes
  pill.className = 'status-pill';
  pill.classList.add(`status-${status}`);
  text.textContent = statusText;

  // Manage row focus
  if (status === 'searching' || status === 'downloading' || status === 'converting' || status === 'metadata') { 
    row.className = 'row-active';
  } else if (status === 'completed') {
    row.className = 'row-completed';
    progressContainer.classList.add('hidden');

    // Add web download button
    if (filename && !document.getElementById(`download-btn-${index}`)) {
      const downloadBtn = document.createElement('a');
      downloadBtn.id = `download-btn-${index}`;
      downloadBtn.href = `/api/download/${encodeURIComponent(filename)}`;
      downloadBtn.className = 'btn-download-song';
      downloadBtn.innerHTML = '<span>Descargar MP3</span>';
      downloadBtn.download = filename;
      pill.appendChild(downloadBtn);
    }
  } else if (status === 'failed') {
    row.className = 'row-failed';
    progressContainer.classList.add('hidden');
  } else {
    row.className = '';
  }

  // Show / hide mini progress bar
  if (status === 'downloading' && percent > 0 && percent < 95) {
    progressContainer.classList.remove('hidden');
    progressBar.style.width = `${percent}%`;
  } else if (status === 'converting') {
    progressContainer.classList.remove('hidden');
    progressBar.style.width = `95%`;
  } else if (status === 'metadata') {
    progressContainer.classList.remove('hidden');
    progressBar.style.width = `98%`;
  } else if (status === 'searching' || status === 'pending') {
    progressContainer.classList.add('hidden');
  }
}

// ==========================================================================
// BUSINESS LOGIC: START & STOP DOWNLOADS
// ==========================================================================

async function startQueueDownloads() {
  if (loadedTracks.length === 0) {
    showToast('No hay canciones cargadas en la cola.');
    return;
  }

  try {
    const res = await fetch('/api/start-downloads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tracks: loadedTracks })
    });

    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Error al iniciar las descargas.');
    }
  } catch (err) {
    console.error('Error starting downloads:', err);
    showToast('Error al conectar con el motor de descargas.');
  }
}

async function stopQueueDownloads() {
  try {
    const res = await fetch('/api/stop-downloads', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Error al detener las descargas.');
    }
  } catch (err) {
    console.error('Error stopping downloads:', err);
    showToast('Error al conectar para detener descargas.');
  }
}

async function openDownloadsFolder() {
  try {
    const res = await fetch('/api/open-folder', { method: 'POST' });
    if (res.ok) {
      showToast('Carpeta de descargas abierta en tu explorador de Windows.');
    } else {
      const data = await res.json();
      showToast(data.error || 'No se pudo abrir la carpeta automáticamente.');
    }
  } catch (err) {
    console.error('Error opening folder:', err);
    showToast('Error al abrir la carpeta de descargas.');
  }
}

// ==========================================================================
// DYNAMIC UI EFFECTS: LOADING & TOASTS
// ==========================================================================

function showLoading(text) {
  elLoadingText.textContent = text;
  elLoadingOverlay.classList.remove('hidden');
}

function hideLoading() {
  elLoadingOverlay.classList.add('hidden');
}

let toastTimeout = null;
function showToast(message) {
  elToastMessage.textContent = message;
  elToast.classList.remove('hidden');

  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }

  toastTimeout = setTimeout(() => {
    elToast.classList.add('hidden');
  }, 4000);
}

// Helper to escape HTML characters
function escapeHtml(str) {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
