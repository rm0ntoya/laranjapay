import { useEffect, useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import { Megaphone } from 'lucide-react';
import { getActiveAnnouncementFn, dismissAnnouncementFn } from '@/lib/api/announcements.functions';

const COUNTDOWN_SECONDS = 5;

export default function AnnouncementModal() {
  const { data: anuncio } = useQuery({
    queryKey: ['active-announcement'],
    queryFn: () => getActiveAnnouncementFn(),
    staleTime: Infinity,
  });

  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(COUNTDOWN_SECONDS);

  const visible = anuncio && anuncio.id !== dismissedId;

  useEffect(() => {
    if (!visible) return;
    setSecondsLeft(COUNTDOWN_SECONDS);
    const interval = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [visible, anuncio?.id]);

  const dismissMut = useMutation({
    mutationFn: (id: string) => dismissAnnouncementFn({ data: { id } }),
  });

  function close() {
    if (!anuncio) return;
    setDismissedId(anuncio.id);
    dismissMut.mutate(anuncio.id);
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0a0a0a] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FF6A00]/15">
                <Megaphone className="h-5 w-5 text-[#FF6A00]" />
              </div>
              <h2 className="text-lg font-semibold text-white">Aviso</h2>
            </div>

            <p className="mb-6 whitespace-pre-wrap text-sm leading-relaxed text-white/80">{anuncio.message}</p>

            <button
              onClick={close}
              disabled={secondsLeft > 0}
              className="w-full rounded-xl bg-[#FF6A00] py-2.5 font-semibold text-black transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
            >
              {secondsLeft > 0 ? `Fechar (${secondsLeft})` : 'Fechar'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
