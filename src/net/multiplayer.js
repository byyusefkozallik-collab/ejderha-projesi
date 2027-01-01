import Peer from 'peerjs';

// ============================================================================
// WEBRTC P2P MULTIPLAYER MOTORU (PeerJS — Yıldız Topolojisi / Oda Kurucu Rölesi)
// Harici sunucu gerektirmez: Oda kurucusu (Host) davet linki (?room=XXXX) üretir,
// katılan herkes WebRTC DataChannel üzerinden 20 Hz durum + anlık PvP / VFX senkronu alır.
// ============================================================================

const ROOM_PREFIX = 'ejdr-v1-';
const MAX_PLAYERS = 6;

const PEER_CONFIG = {
  debug: 0,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' }
    ]
  }
};

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function extractRoomCode(rawInput) {
  if (!rawInput) return '';
  const str = String(rawInput).trim();
  if (!str) return '';
  try {
    if (str.includes('http://') || str.includes('https://') || str.includes('?')) {
      const url = new URL(str.startsWith('http') ? str : `https://x.local/${str.replace(/^\/+/, '')}`);
      const q = url.searchParams.get('room');
      if (q) return q.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    }
  } catch {
    // düz kod olarak işle
  }
  return str.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
}

export function getInviteRoomFromUrl() {
  try {
    const params = new URLSearchParams(window.location.search);
    return extractRoomCode(params.get('room') || '');
  } catch {
    return '';
  }
}

const PUBLIC_GITHUB_PAGES_URL = 'https://byyusefkozallik-collab.github.io/ejderha-projesi/';

export function buildInviteUrl(roomCode) {
  const host = window.location.hostname || '';
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host === '';
  // Localhost linki dışarıdan açılamayacağı için arkadaşlara her zaman canlı github.io linkini üret!
  const base = isLocal
    ? PUBLIC_GITHUB_PAGES_URL
    : `${window.location.origin}${window.location.pathname}`;
  return `${base}?room=${encodeURIComponent(roomCode)}`;
}

export function createMultiplayerClient(callbacks = {}) {
  let peer = null;
  let role = 'offline'; // 'offline' | 'host' | 'client'
  let roomCode = '';
  let localId = '';
  let localName = 'Ejderha';
  let localDragonId = 'fire';
  let statusText = 'Çevrimdışı (Tek Oyunculu)';

  // Host tarafında bağlı client'lar: peerId -> { conn, name, dragonId }
  const hostConns = new Map();
  // Client tarafında host bağlantısı
  let hostConn = null;
  // Tüm odadaki bilinen diğer oyuncular: peerId -> { id, name, dragonId, isHost }
  const peersMeta = new Map();

  let getWorldStateFn = () => ({ mapId: 'bosphorus', timeIdx: 0, weatherIdx: 0 });
  let sendAccumulator = 0;

  function notifyStatus(nextStatus, isError = false) {
    statusText = nextStatus;
    if (callbacks.onStatusChange) {
      callbacks.onStatusChange({
        role,
        roomCode,
        localId,
        statusText,
        isError,
        connected: role === 'host' || (role === 'client' && hostConn && hostConn.open),
        players: getRosterList()
      });
    }
  }

  function getRosterList() {
    const list = [];
    if (role !== 'offline' && localId) {
      list.push({
        id: localId,
        name: localName,
        dragonId: localDragonId,
        isLocal: true,
        isHost: role === 'host'
      });
    }
    peersMeta.forEach((p) => {
      list.push({
        id: p.id,
        name: p.name,
        dragonId: p.dragonId,
        isLocal: false,
        isHost: Boolean(p.isHost)
      });
    });
    return list;
  }

  function safeSend(conn, data) {
    if (!conn || !conn.open) return;
    try {
      conn.send(data);
    } catch {
      // bağlantı kapanırken sessiz geç
    }
  }

  function broadcastFromHost(data, excludePeerId = null) {
    hostConns.forEach((entry, pid) => {
      if (pid === excludePeerId) return;
      safeSend(entry.conn, data);
    });
  }

  function sendToNetwork(data) {
    if (role === 'host') {
      broadcastFromHost(data, null);
    } else if (role === 'client' && hostConn && hostConn.open) {
      safeSend(hostConn, data);
    }
  }

  function handleIncomingPacket(fromId, msg) {
    if (!msg || typeof msg !== 'object') return;
    const type = msg.t;

    if (role === 'host') {
      if (type === 'hello') {
        const entry = hostConns.get(fromId);
        if (!entry) return;
        entry.name = String(msg.name || 'Ejderha').slice(0, 18);
        entry.dragonId = String(msg.dragonId || 'fire');
        peersMeta.set(fromId, { id: fromId, name: entry.name, dragonId: entry.dragonId, isHost: false });

        // Yeni gelene mevcut oda + dünya + tüm oyuncuların bilgisini gönder
        const existingPeers = [
          { id: localId, name: localName, dragonId: localDragonId, isHost: true }
        ];
        peersMeta.forEach((pm) => {
          if (pm.id !== fromId) existingPeers.push(pm);
        });
        const ws = getWorldStateFn();
        safeSend(entry.conn, {
          t: 'welcome',
          yourId: fromId,
          roomCode,
          world: ws,
          peers: existingPeers
        });

        // Diğer herkese yeni oyuncuyu duyur
        const joinPayload = { t: 'peer_join', peer: { id: fromId, name: entry.name, dragonId: entry.dragonId, isHost: false } };
        broadcastFromHost(joinPayload, fromId);
        if (callbacks.onPeerJoin) callbacks.onPeerJoin(joinPayload.peer);
        notifyStatus(`Oda Aktif (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'profile') {
        const pm = peersMeta.get(fromId);
        if (pm) {
          if (msg.name) pm.name = String(msg.name).slice(0, 18);
          if (msg.dragonId) pm.dragonId = String(msg.dragonId);
        }
        const fwd = { t: 'profile', id: fromId, name: pm ? pm.name : msg.name, dragonId: pm ? pm.dragonId : msg.dragonId };
        broadcastFromHost(fwd, fromId);
        if (callbacks.onPeerProfile) callbacks.onPeerProfile(fwd);
        notifyStatus(`Oda Aktif (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'state') {
        msg.id = fromId;
        broadcastFromHost(msg, fromId);
        if (callbacks.onRemoteState) callbacks.onRemoteState(fromId, msg);
        return;
      }

      if (type === 'vfx') {
        msg.id = fromId;
        broadcastFromHost(msg, fromId);
        if (callbacks.onRemoteVfx) callbacks.onRemoteVfx(fromId, msg);
        return;
      }

      if (type === 'hit') {
        msg.attackerId = fromId;
        if (msg.targetId === localId) {
          if (callbacks.onIncomingHit) callbacks.onIncomingHit(msg);
        } else {
          const targetEntry = hostConns.get(msg.targetId);
          if (targetEntry) safeSend(targetEntry.conn, msg);
        }
        return;
      }

      if (type === 'kill') {
        broadcastFromHost(msg, fromId);
        if (callbacks.onKillFeed) callbacks.onKillFeed(msg);
        return;
      }
      return;
    }

    // --- CLIENT TARAFI ---
    if (role === 'client') {
      if (type === 'welcome') {
        localId = msg.yourId || localId;
        peersMeta.clear();
        if (Array.isArray(msg.peers)) {
          msg.peers.forEach((p) => {
            if (p.id && p.id !== localId) {
              peersMeta.set(p.id, p);
              if (callbacks.onPeerJoin) callbacks.onPeerJoin(p, true);
            }
          });
        }
        if (msg.world && callbacks.onWorldSync) {
          callbacks.onWorldSync(msg.world);
        }
        notifyStatus(`Odaya Bağlı: ${roomCode} (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'room_full') {
        notifyStatus('Oda dolu (En fazla 6 oyuncu)', true);
        disconnect(true);
        return;
      }

      if (type === 'peer_join' && msg.peer && msg.peer.id !== localId) {
        peersMeta.set(msg.peer.id, msg.peer);
        if (callbacks.onPeerJoin) callbacks.onPeerJoin(msg.peer, false);
        notifyStatus(`Odaya Bağlı: ${roomCode} (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'peer_leave' && msg.id) {
        const left = peersMeta.get(msg.id);
        peersMeta.delete(msg.id);
        if (callbacks.onPeerLeave) callbacks.onPeerLeave(msg.id, left);
        notifyStatus(`Odaya Bağlı: ${roomCode} (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'profile' && msg.id && msg.id !== localId) {
        const pm = peersMeta.get(msg.id);
        if (pm) {
          if (msg.name) pm.name = msg.name;
          if (msg.dragonId) pm.dragonId = msg.dragonId;
        }
        if (callbacks.onPeerProfile) callbacks.onPeerProfile(msg);
        notifyStatus(`Odaya Bağlı: ${roomCode} (${getRosterList().length} oyuncu)`);
        return;
      }

      if (type === 'world_sync' && msg.world) {
        if (callbacks.onWorldSync) callbacks.onWorldSync(msg.world);
        return;
      }

      if (type === 'state' && msg.id && msg.id !== localId) {
        if (callbacks.onRemoteState) callbacks.onRemoteState(msg.id, msg);
        return;
      }

      if (type === 'vfx' && msg.id && msg.id !== localId) {
        if (callbacks.onRemoteVfx) callbacks.onRemoteVfx(msg.id, msg);
        return;
      }

      if (type === 'hit' && msg.targetId === localId) {
        if (callbacks.onIncomingHit) callbacks.onIncomingHit(msg);
        return;
      }

      if (type === 'kill') {
        if (callbacks.onKillFeed) callbacks.onKillFeed(msg);
      }
    }
  }

  function disconnect(keepErrorMsg = false) {
    hostConns.forEach((entry) => {
      try {
        entry.conn.close();
      } catch {}
    });
    hostConns.clear();
    if (hostConn) {
      try {
        hostConn.close();
      } catch {}
      hostConn = null;
    }
    if (peer) {
      try {
        peer.destroy();
      } catch {}
      peer = null;
    }
    const prevPeers = Array.from(peersMeta.entries());
    peersMeta.clear();
    prevPeers.forEach(([pid, meta]) => {
      if (callbacks.onPeerLeave) callbacks.onPeerLeave(pid, meta, true);
    });

    role = 'offline';
    roomCode = '';
    localId = '';
    if (!keepErrorMsg) {
      notifyStatus('Çevrimdışı (Tek Oyunculu)');
    }
  }

  function hostRoom(playerName, dragonId, customCode = '') {
    disconnect();
    localName = String(playerName || 'Ejderha').trim().slice(0, 18) || 'Ejderha';
    localDragonId = dragonId || 'fire';
    roomCode = extractRoomCode(customCode) || generateRoomCode();
    role = 'host';
    notifyStatus('Oda kuruluyor...');

    const peerId = `${ROOM_PREFIX}${roomCode}`;
    peer = new Peer(peerId, PEER_CONFIG);

    peer.on('open', (id) => {
      localId = id;
      try {
        const nextUrl = `${window.location.pathname}?room=${roomCode}`;
        window.history.replaceState(null, '', nextUrl);
      } catch {}
      notifyStatus(`Oda Aktif — Davet linkini paylaş! (1 oyuncu)`);
    });

    peer.on('connection', (conn) => {
      if (hostConns.size + 1 >= MAX_PLAYERS) {
        conn.on('open', () => {
          safeSend(conn, { t: 'room_full' });
          setTimeout(() => conn.close(), 150);
        });
        return;
      }

      const remoteId = conn.peer;
      hostConns.set(remoteId, { conn, name: 'Ejderha', dragonId: 'fire' });

      conn.on('data', (data) => {
        handleIncomingPacket(remoteId, data);
      });

      const cleanupConn = () => {
        if (!hostConns.has(remoteId)) return;
        hostConns.delete(remoteId);
        const leftMeta = peersMeta.get(remoteId);
        peersMeta.delete(remoteId);
        broadcastFromHost({ t: 'peer_leave', id: remoteId }, remoteId);
        if (callbacks.onPeerLeave) callbacks.onPeerLeave(remoteId, leftMeta, false);
        notifyStatus(`Oda Aktif (${getRosterList().length} oyuncu)`);
      };

      conn.on('close', cleanupConn);
      conn.on('error', cleanupConn);
    });

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id') {
        // Kod çakıştıysa otomatik yeni kodla kur
        hostRoom(localName, localDragonId, generateRoomCode());
        return;
      }
      notifyStatus(`Bağlantı hatası: ${(err && err.type) || 'PeerJS'}`, true);
    });

    return roomCode;
  }

  function joinRoom(rawRoomOrUrl, playerName, dragonId) {
    const code = extractRoomCode(rawRoomOrUrl);
    if (!code) {
      notifyStatus('Geçerli bir oda kodu veya davet linki gir!', true);
      return false;
    }

    disconnect();
    localName = String(playerName || 'Ejderha').trim().slice(0, 18) || 'Ejderha';
    localDragonId = dragonId || 'fire';
    roomCode = code;
    role = 'client';
    notifyStatus(`${code} odasına bağlanılıyor...`);

    peer = new Peer(undefined, PEER_CONFIG);

    peer.on('open', (id) => {
      localId = id;
      const targetHostId = `${ROOM_PREFIX}${code}`;
      hostConn = peer.connect(targetHostId, { reliable: true });

      hostConn.on('open', () => {
        safeSend(hostConn, { t: 'hello', name: localName, dragonId: localDragonId });
        notifyStatus(`${code} odasına girildi!`);
      });

      hostConn.on('data', (data) => {
        handleIncomingPacket(targetHostId, data);
      });

      hostConn.on('close', () => {
        if (role === 'client') {
          notifyStatus('Oda kurucusu ayrıldı — bağlantı kapandı.', true);
          disconnect(true);
        }
      });

      hostConn.on('error', () => {
        notifyStatus('Odaya bağlanılamadı. Kurucunun odası açık mı?', true);
      });
    });

    peer.on('error', (err) => {
      const msg =
        err && err.type === 'peer-unavailable'
          ? `${code} odası bulunamadı (oda kapalı veya kod yanlış).`
          : `Bağlantı hatası: ${(err && err.type) || 'WebRTC'}`;
      notifyStatus(msg, true);
    });

    return true;
  }

  function updateLocalProfile(nextName, nextDragonId) {
    if (nextName) localName = String(nextName).trim().slice(0, 18) || localName;
    if (nextDragonId) localDragonId = nextDragonId;
    if (role !== 'offline') {
      sendToNetwork({ t: 'profile', id: localId, name: localName, dragonId: localDragonId });
      notifyStatus(statusText);
    }
  }

  function broadcastWorldState(worldState) {
    if (role !== 'host') return;
    broadcastFromHost({ t: 'world_sync', world: worldState }, null);
  }

  function sendPlayerState(dt, snapshotOrGetter) {
    if (role === 'offline') return;
    if (role === 'host' && hostConns.size === 0) return;
    if (role === 'client' && (!hostConn || !hostConn.open)) return;

    sendAccumulator += dt;
    if (sendAccumulator < 0.055) return; // ~18 Hz pürüzsüz senkron (yalnızca gönderim anında snapshot üretir -> %70 daha az GC!)
    sendAccumulator = 0;
    const snapshot = typeof snapshotOrGetter === 'function' ? snapshotOrGetter() : snapshotOrGetter;
    if (!snapshot) return;
    snapshot.t = 'state';
    snapshot.id = localId;
    sendToNetwork(snapshot);
  }

  function sendHit(hitPayload) {
    if (role === 'offline') return;
    hitPayload.t = 'hit';
    hitPayload.attackerId = localId;
    hitPayload.attackerName = localName;
    if (role === 'host') {
      const targetEntry = hostConns.get(hitPayload.targetId);
      if (targetEntry) safeSend(targetEntry.conn, hitPayload);
    } else if (hostConn && hostConn.open) {
      safeSend(hostConn, hitPayload);
    }
  }

  function sendVfx(vfxPayload) {
    if (role === 'offline') return;
    if (role === 'host' && hostConns.size === 0) return;
    if (role === 'client' && (!hostConn || !hostConn.open)) return;
    vfxPayload.t = 'vfx';
    vfxPayload.id = localId;
    sendToNetwork(vfxPayload);
  }

  function sendKillEvent(killerName, victimName, element) {
    if (role === 'offline') return;
    const payload = { t: 'kill', killerName, victimName, element };
    sendToNetwork(payload);
    if (callbacks.onKillFeed) callbacks.onKillFeed(payload);
  }

  return {
    setWorldStateGetter(fn) {
      getWorldStateFn = fn;
    },
    hostRoom,
    joinRoom,
    disconnect,
    updateLocalProfile,
    broadcastWorldState,
    sendPlayerState,
    sendHit,
    sendVfx,
    sendKillEvent,
    isConnected: () => role === 'host' || (role === 'client' && Boolean(hostConn && hostConn.open)),
    isHost: () => role === 'host',
    getRole: () => role,
    getRoomCode: () => roomCode,
    getInviteUrl: () => (roomCode ? buildInviteUrl(roomCode) : ''),
    getLocalId: () => localId,
    getLocalName: () => localName,
    getRosterList
  };
}
