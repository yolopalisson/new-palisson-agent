'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowUp } from 'lucide-react';

const SHOW_AFTER_PX = 400;

export function ScrollToTop() {
  const [visible, setVisible] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    let raf = 0;

    const update = () => {
      raf = 0;
      setVisible(window.scrollY > SHOW_AFTER_PX);
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  function jumpToTop() {
    window.scrollTo({
      top: 0,
      behavior: reduce ? 'auto' : 'smooth',
    });

    // Move focus to the main landmark so focus is not lost when the button hides
    requestAnimationFrame(() => {
      const main = document.getElementById('main');
      if (main) main.focus({ preventScroll: true });
    });
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={jumpToTop}
          aria-label="Back to top"
          title="Back to top"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.9 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.9 }}
          transition={{ duration: reduce ? 0.12 : 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="pal-glass-control pal-focus fixed bottom-4 left-4 z-40 inline-flex items-center justify-center min-h-11 min-w-11 sm:min-h-10 sm:min-w-10 rounded-2xl shadow-lg print:hidden"
          style={{ marginBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          <ArrowUp aria-hidden="true" className="w-5 h-5" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}