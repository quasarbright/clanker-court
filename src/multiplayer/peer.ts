import Peer from "peerjs";
import type { DataConnection } from "peerjs";

export interface RoomHandle {
  roomCode: string;
  destroy: () => void;
}

export interface ConnectionHandle {
  send: (msg: object) => void;
  destroy: () => void;
}

const PATIENCE_MS = 20000;
// PeerJS can wait forever on a server or a player that doesn't answer.
function giveUp(peer: Peer, reject: (e: Error) => void) {
  const timer = setTimeout(() => {
    peer.destroy();
    reject(new Error("Timed out"));
  }, PATIENCE_MS);
  return () => clearTimeout(timer);
}

// Closing the tab hangs up, so the other player hears about it right away.
function hangUpOnLeave(peer: Peer) {
  window.addEventListener("pagehide", () => peer.destroy(), { once: true });
}

export function createRoom(
  onConnection: (send: (msg: object) => void) => void,
  onData: (msg: unknown) => void,
  onGone: () => void, // the other player left
): Promise<RoomHandle> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(), done = giveUp(peer, reject);
    hangUpOnLeave(peer);
    peer.on("error", reject);
    peer.on("open", (id) => {
      done();
      peer.on("connection", (conn: DataConnection) => {
        conn.on("open", () => {
          const send = (msg: object) => conn.send(msg);
          onConnection(send);
          conn.on("data", onData);
          conn.on("close", onGone);
        });
      });
      resolve({ roomCode: id, destroy: () => peer.destroy() });
    });
  });
}

export function joinRoom(
  roomCode: string,
  onData: (msg: unknown) => void,
  onGone: () => void,
): Promise<ConnectionHandle> {
  return new Promise((resolve, reject) => {
    const peer = new Peer(), done = giveUp(peer, reject);
    hangUpOnLeave(peer);
    peer.on("error", reject);
    peer.on("open", () => {
      const conn = peer.connect(roomCode, { reliable: true });
      conn.on("error", reject);
      conn.on("open", () => {
        done();
        conn.on("data", onData);
        conn.on("close", onGone);
        resolve({ send: (msg: object) => conn.send(msg), destroy: () => peer.destroy() });
      });
    });
  });
}
