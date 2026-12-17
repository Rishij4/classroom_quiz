import { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

export function useSocket({ enabled, auth, handlers = {} }) {
  const [connectionState, setConnectionState] = useState('connecting');
  const [connectionError, setConnectionError] = useState('');
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const authKey = JSON.stringify(auth || {});

  useEffect(() => {
    if (!enabled) {
      setConnectionState('disconnected');
      return undefined;
    }

    const socketUrl = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    setConnectionState('connecting');
    setConnectionError('');

    const socket = io(socketUrl, {
      auth,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on('connect', () => {
      setConnectionState('connected');
      setConnectionError('');
    });

    socket.io.on('reconnect_attempt', () => {
      setConnectionState('reconnecting');
    });

    socket.on('disconnect', (reason) => {
      if (reason !== 'io client disconnect') {
        setConnectionState('reconnecting');
      }
    });

    socket.on('connect_error', (err) => {
      setConnectionState('reconnecting');
      setConnectionError(err?.message || 'Unable to connect to live session.');
    });

    const eventNames = Object.keys(handlersRef.current);
    const listeners = eventNames.map((eventName) => {
      const listener = (payload) => {
        const fn = handlersRef.current[eventName];
        if (typeof fn === 'function') {
          fn(payload);
        }
      };
      socket.on(eventName, listener);
      return [eventName, listener];
    });

    return () => {
      listeners.forEach(([eventName, listener]) => {
        socket.off(eventName, listener);
      });
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, authKey]);

  return {
    connectionState,
    connectionError,
  };
}
