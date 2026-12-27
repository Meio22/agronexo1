import { useLayoutEffect, useState } from 'react';

const CHAVE = 'agronexo-tema';
const ler = () => { try { return localStorage.getItem(CHAVE) === 'escuro'; } catch { return false; } };

/** Tema escuro só no painel da equipe: ao sair dele, app do cooperado, portal e login voltam ao claro. */
export function useTema() {
  const [escuro, setEscuro] = useState(ler);
  useLayoutEffect(() => {
    const raiz = document.documentElement, aplicar = (v: boolean) => raiz.classList.toggle('dark', v);
    // Impressão sempre no claro
    const antes = () => aplicar(false), depois = () => aplicar(escuro);
    aplicar(escuro);
    window.addEventListener('beforeprint', antes);
    window.addEventListener('afterprint', depois);
    return () => { aplicar(false); window.removeEventListener('beforeprint', antes); window.removeEventListener('afterprint', depois); };
  }, [escuro]);
  return { escuro, trocar: () => setEscuro((v) => { try { localStorage.setItem(CHAVE, v ? 'claro' : 'escuro'); } catch { /* sem armazenamento: vale só nesta página */ } return !v; }) };
}
