import { AuthFrame } from '@/components/layout/AuthFrame';

/** Pages de connexion : panneau vert forêt + formulaire (voir AuthFrame). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>;
}
