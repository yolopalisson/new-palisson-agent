'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Menu, X } from 'lucide-react';

export const NAV_ITEMS = [
  { href: '/', label: 'Home' },
  { href: '/search', label: 'Search' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/briefs', label: 'Briefs' },
  { href: '/approvals', label: 'Approvals' },
  { href: '/research', label: 'Research' },
  { href: '/brand-voice', label: 'Brand voice' },
  { href: '/audit', label: 'Audit' },
];

export function NavLinks() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const overlayVariants = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    exit: { opacity: 0 },
  };

  const drawerVariants = reduce
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { x: '100%' },
        animate: { x: 0 },
        exit: { x: '100%' },
      };

  return (
    <>
      {/* Desktop navigation */}
      <nav aria-label="Primary" className="hidden lg:flex">
        <ul className="flex items-center gap-0.5">
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(item.href + '/');

            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`relative isolate inline-flex items-center min-h-9 whitespace-nowrap px-2.5 py-1.5 rounded-lg text-sm transition-colors pal-focus ${
                    active
                      ? 'text-[var(--pal-brand-ink)] font-semibold'
                      : 'text-[var(--pal-ink)] hover:bg-[var(--pal-neutral-soft)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="pal-desktop-nav-pill"
                      transition={
                        reduce
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 420, damping: 34 }
                      }
                      className="absolute inset-0 rounded-lg bg-[var(--pal-brand-soft)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Mobile / tablet hamburger menu */}
      <div className="lg:hidden">
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Trigger asChild>
            <button
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={open}
              className="pal-glass-control inline-flex items-center justify-center min-h-11 min-w-11 pal-focus"
            >
              <Menu aria-hidden="true" className="w-5 h-5" />
            </button>
          </Dialog.Trigger>

          <AnimatePresence>
            {open && (
              <Dialog.Portal forceMount>
                <Dialog.Overlay asChild forceMount>
                  <motion.div
                    variants={overlayVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={{ duration: reduce ? 0 : 0.2 }}
                    className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm"
                  />
                </Dialog.Overlay>

                <Dialog.Content asChild forceMount>
                  <motion.div
                    variants={drawerVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    transition={
                      reduce
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 320, damping: 32, mass: 0.8 }
                    }
                    className="pal-glass-strong pal-drawer fixed inset-y-0 right-0 z-50 w-72 max-w-[86vw] p-5 shadow-2xl flex flex-col justify-between border-l border-[var(--pal-border)]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3 pb-4 border-b border-[var(--pal-border)]">
                        <Dialog.Title className="text-base font-semibold tracking-tight text-[var(--pal-ink)]">
                          Palisson Agent
                        </Dialog.Title>
                        <Dialog.Close asChild>
                          <button
                            type="button"
                            aria-label="Close navigation menu"
                            className="pal-glass-control inline-flex items-center justify-center min-h-11 min-w-11 pal-focus"
                          >
                            <X aria-hidden="true" className="w-5 h-5" />
                          </button>
                        </Dialog.Close>
                      </div>

                      <Dialog.Description className="sr-only">
                        Site navigation and sign out.
                      </Dialog.Description>

                      <nav aria-label="Mobile primary" className="mt-4">
                        <ul className="space-y-1">
                          {NAV_ITEMS.map((item) => {
                            const active =
                              item.href === '/'
                                ? pathname === '/'
                                : pathname === item.href ||
                                  pathname.startsWith(item.href + '/');

                            return (
                              <li key={item.href}>
                                <Link
                                  href={item.href}
                                  onClick={() => setOpen(false)}
                                  aria-current={active ? 'page' : undefined}
                                  className={`pal-squircle flex items-center min-h-11 px-3 rounded-xl text-sm font-medium pal-focus transition-colors ${
                                    active
                                      ? 'bg-[var(--pal-brand-soft)] text-[var(--pal-brand-ink)] font-semibold'
                                      : 'text-[var(--pal-ink)] hover:bg-[var(--pal-neutral-soft)]'
                                  }`}
                                >
                                  {item.label}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      </nav>
                    </div>

                    <form
                      action="/api/auth/logout"
                      method="post"
                      className="pt-4 border-t border-[var(--pal-border)]"
                    >
                      <button type="submit" className="w-full pal-btn-secondary pal-focus">
                        Sign out
                      </button>
                    </form>
                  </motion.div>
                </Dialog.Content>
              </Dialog.Portal>
            )}
          </AnimatePresence>
        </Dialog.Root>
      </div>
    </>
  );
}