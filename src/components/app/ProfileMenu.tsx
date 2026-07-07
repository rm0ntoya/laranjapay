import { useState, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { Trophy, ShieldCheck, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAchievementsFn } from '@/lib/api/achievements.functions';
import { logoutFn } from '@/lib/api/auth.functions';
import { clearRememberMe } from '@/hooks/useIdleTimeout';

function initials(nome: string): string {
  const parts = nome.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || 'U';
}

export function ProfileMenu() {
  const { data } = useQuery({ queryKey: ['achievements'], queryFn: () => getAchievementsFn() });
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  if (!data || !data.loggedIn) return null;

  const logout = async () => { clearRememberMe(); await logoutFn(); navigate({ to: '/' }); };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label="Perfil"
        className="grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-gradient-brand text-sm font-bold text-primary-foreground"
      >
        {data.userAvatarAssetId ? (
          <img src={`/api/link-asset/${data.userAvatarAssetId}`} alt="" className="h-full w-full object-cover" />
        ) : (
          initials(data.userNome)
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-card shadow-elevated">
          <div className="border-b border-border px-4 py-3">
            <p className="truncate text-sm font-semibold text-foreground">{data.userNome}</p>
            <p className="truncate text-xs text-muted-foreground">{data.userEmail}</p>
          </div>
          <Link to="/app/conquistas" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-muted">
            <Trophy className="h-4 w-4 text-lp-orange" /> Conquistas
          </Link>
          <Link to="/app/config/seguranca" onClick={() => setOpen(false)} className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-foreground hover:bg-muted">
            <ShieldCheck className="h-4 w-4 text-muted-foreground" /> Segurança
          </Link>
          <button onClick={logout} className={cn('flex w-full items-center gap-2.5 border-t border-border px-4 py-2.5 text-sm text-destructive hover:bg-muted')}>
            <LogOut className="h-4 w-4" /> Sair
          </button>
        </div>
      )}
    </div>
  );
}
