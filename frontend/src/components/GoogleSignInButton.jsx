import { useEffect, useRef, useState } from 'react';
import apiClient from '../api/apiClient';

let cachedConfig = null;
let configPromise = null;

function fetchAuthConfig() {
  if (cachedConfig) return Promise.resolve(cachedConfig);
  if (!configPromise) {
    configPromise = apiClient
      .get('/auth/config')
      .then(({ data }) => {
        cachedConfig = data;
        return data;
      })
      .catch(() => {
        configPromise = null;
        return { googleEnabled: false, googleClientId: null, passwordResetEmailEnabled: false };
      });
  }
  return configPromise;
}

function loadGisScript() {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve(window.google);
      return;
    }
    const existing = document.querySelector('script[data-voyageai-gis="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener('error', reject, { once: true });
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.defer = true;
    s.dataset.voyageaiGis = '1';
    s.onload = () => resolve(window.google);
    s.onerror = reject;
    document.head.appendChild(s);
  });
}

export default function GoogleSignInButton({ onCredential, onError, text = 'continue_with' }) {
  const btnRef = useRef(null);
  const [config, setConfig] = useState(cachedConfig);

  useEffect(() => {
    let active = true;
    fetchAuthConfig().then((cfg) => {
      if (active) setConfig(cfg);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!config?.googleEnabled || !config?.googleClientId || !btnRef.current) return;
    let active = true;
    loadGisScript()
      .then((g) => {
        if (!active || !g?.accounts?.id || !btnRef.current) return;
        g.accounts.id.initialize({
          client_id: config.googleClientId,
          callback: (response) => {
            if (response?.credential) {
              onCredential?.(response.credential);
            } else {
              onError?.('Google sign-in did not return a credential.');
            }
          },
        });
        btnRef.current.innerHTML = '';
        g.accounts.id.renderButton(btnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width: Math.min(360, Math.max(240, btnRef.current.clientWidth || 320)),
        });
      })
      .catch(() => {
        if (active) onError?.('Could not load Google Sign-In script.');
      });
    return () => {
      active = false;
    };
  }, [config?.googleEnabled, config?.googleClientId, onCredential, onError, text]);

  if (!config?.googleEnabled) {
    return null;
  }

  return (
    <div className="mt-4">
      <div className="relative my-4 flex items-center justify-center">
        <div className="w-full border-t border-[#E8E4DC]" />
        <span className="shrink-0 bg-white px-3 text-[11px] font-medium uppercase tracking-wider text-[#57534E]">
          or
        </span>
        <div className="w-full border-t border-[#E8E4DC]" />
      </div>
      <div ref={btnRef} className="flex min-h-[42px] w-full justify-center" />
    </div>
  );
}
