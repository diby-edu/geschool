'use client';

import { useActionState, useState, type KeyboardEvent } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useFormStatus } from 'react-dom';
import { registerSchoolAction } from '../actions';
import type { FormState } from '@/lib/forms';
import { MODULES, PARENT_PORTAL_PRICE, formatFrancs } from '../catalog';

const STEP_LABELS = ['Établissement', 'Modules', 'Votre compte'];

const EDUCATION_TRACKS = [
  { code: 'GENERAL', name: 'GÉNÉRAL', desc: '6ème à Tle (séries A, C, D)' },
  { code: 'TECHNIQUE', name: 'TECHNIQUE', desc: 'Séries B, F, G, T' },
  { code: 'PROFESSIONNEL', name: 'PROFESSIONNEL', desc: 'BEP, BT, CAP, CQP, FQ' },
] as const;

const PARENT_BENEFIT = 'Familles informées en direct, sans appel ni message à rédiger';

const fmt = formatFrancs;

function toggleInSet(set: Set<string>, code: string): Set<string> {
  const next = new Set(set);
  if (next.has(code)) next.delete(code);
  else next.add(code);
  return next;
}

/**
 * Une carte à cocher utilisable au clavier (Tab, Espace, Entrée) et annoncée par
 * un lecteur d'écran. Pas une vraie case : React 19 la décocherait après un envoi
 * refusé, alors que l'écran la montrerait toujours cochée.
 */
function checkCard(label: string, checked: boolean, toggle: () => void) {
  return {
    role: 'checkbox',
    'aria-checked': checked,
    'aria-label': label,
    tabIndex: 0,
    onClick: toggle,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      toggle();
    },
  } as const;
}

type Fields = {
  name: string;
  city: string;
  neighborhood: string;
  registrationNumber: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
};

const EMPTY_FIELDS: Fields = {
  name: '', city: '', neighborhood: '', registrationNumber: '',
  firstName: '', lastName: '', phone: '', email: '', password: '', confirmPassword: '',
};

function WizardSubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className="mkt-pill" disabled={pending} aria-busy={pending}>
      {pending ? 'Un instant…' : 'Démarrer mon essai gratuit →'}
    </button>
  );
}

export function SignupWizard() {
  const [state, formAction] = useActionState<FormState, FormData>(registerSchoolAction, {});
  const err = state.fieldErrors ?? {};

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [fields, setFields] = useState<Fields>({ ...EMPTY_FIELDS, ...state.values });
  const [logoName, setLogoName] = useState<string | null>(null);
  // Le mot de passe se saisit deux fois : pouvoir le relire evite de le
  // retaper trois fois sans savoir laquelle des deux frappes etait fausse.
  const [voirMdp, setVoirMdp] = useState(false);
  const [tracks, setTracks] = useState<Set<string>>(new Set(['GENERAL']));
  const [modules, setModules] = useState<Set<string>>(new Set(['SCOL']));

  function setField(name: keyof Fields, value: string) {
    setFields((f) => ({ ...f, [name]: value }));
  }

  const total = MODULES.filter((m) => modules.has(m.code)).reduce((s, m) => s + m.price, 0);
  const benefits: string[] = MODULES.filter((m) => modules.has(m.code)).flatMap((m) => m.benefits);
  // L'Espace Parent est inclus pour tous les etablissements : ce n'est plus un choix.
  benefits.push(PARENT_BENEFIT);

  const step1Valid =
    fields.name.trim() !== '' &&
    fields.city.trim() !== '' &&
    fields.neighborhood.trim() !== '' &&
    tracks.size > 0;
  const step2Valid = modules.size > 0;

  return (
    <div className="mkt-wiz-shell">
      <div className="mkt-wiz-stepper">
        {STEP_LABELS.map((label, i) => {
          const n = i + 1;
          const st = n < step ? 'done' : n === step ? 'active' : '';
          return (
            <span key={label} style={{ display: 'flex', alignItems: 'center' }}>
              <span className={`mkt-wiz-pip ${st}`}>
                <span className="dot">{n < step ? '✓' : n}</span>
                <span className="label">{label}</span>
              </span>
              {n < STEP_LABELS.length ? <span className={`mkt-wiz-line ${n < step ? 'done' : ''}`} /> : null}
            </span>
          );
        })}
      </div>

      {state.error ? (
        <div className="mkt-wiz-panel" style={{ marginBottom: 16, borderColor: '#d1476b', color: '#d1476b' }}>
          {state.error}
        </div>
      ) : null}

      <form action={formAction}>
        {/* ---------------- Étape 1 — Établissement ---------------- */}
        <section className="mkt-wiz-panel" style={{ display: step === 1 ? undefined : 'none' }}>
          <span className="mkt-wiz-eyebrow">1 · Votre établissement</span>
          <h1 className="mkt-display">Présentez votre établissement</h1>
          <p className="sub">Ces informations seront visibles par vos enseignants et vos parents.</p>

          <div className="mkt-wiz-photo-row">
            <label className="mkt-wiz-photo-drop" style={{ cursor: 'pointer' }}>
              {logoName ? '✓' : '🏫'}
              <input
                type="file"
                name="logo"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => setLogoName(e.target.files?.[0]?.name ?? null)}
              />
            </label>
            <div className="txt">
              Logo ou photo de l&apos;établissement
              <br />
              {logoName ?? '(optionnel, modifiable plus tard)'}
            </div>
          </div>

          <label className="mkt-wiz-field">
            <span className="lbl">
              Nom complet de l&apos;établissement <span className="req">*</span>
            </span>
            <input
              type="text"
              name="name"
              placeholder="Ex. Groupe Scolaire Les Cocotiers"
              value={fields.name}
              onChange={(e) => setField('name', e.target.value)}
              required
            />
            {err.name ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.name[0]}</p> : null}
          </label>

          <div className="mkt-wiz-grid2">
            <label className="mkt-wiz-field">
              <span className="lbl">
                Ville <span className="req">*</span>
              </span>
              <input type="text" name="city" placeholder="Ex. Abidjan" value={fields.city} onChange={(e) => setField('city', e.target.value)} required />
            </label>
            <label className="mkt-wiz-field">
              <span className="lbl">
                Quartier <span className="req">*</span>
              </span>
              <input
                type="text"
                name="neighborhood"
                placeholder="Ex. Yopougon"
                value={fields.neighborhood}
                onChange={(e) => setField('neighborhood', e.target.value)}
                required
              />
            </label>
          </div>

          <label className="mkt-wiz-field">
            <span className="lbl">Code officiel de l&apos;école (facultatif)</span>
            <input
              type="text"
              name="registrationNumber"
              placeholder="Ex. 000206"
              value={fields.registrationNumber}
              onChange={(e) => setField('registrationNumber', e.target.value)}
            />
            <p className="mkt-wiz-hint">
              Si le Ministère a donné un code à votre école, saisissez-le ici ; sinon, laissez vide. Dans les deux cas, l&apos;application
              donne à votre école son propre <strong>code de connexion à 6 chiffres</strong> dès l&apos;inscription : c&apos;est lui que votre
              personnel, vos enseignants et les parents utiliseront pour se connecter.
            </p>
            {err.registrationNumber ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.registrationNumber[0]}</p> : null}
          </label>

          <div className="mkt-wiz-field" style={{ marginTop: 8 }} role="group" aria-labelledby="ordres-label">
            <span className="lbl" id="ordres-label">
              Ordres d&apos;enseignement proposés <span className="req">*</span>
            </span>
            <p className="mkt-wiz-hint" style={{ marginBottom: 12 }}>
              Cochez ce qui existe chez vous aujourd&apos;hui — un ajustement reste toujours possible.
            </p>
            <div className="mkt-wiz-order-grid">
              {EDUCATION_TRACKS.map((t) => (
                <div
                  key={t.code}
                  className={`mkt-wiz-order-card ${tracks.has(t.code) ? 'on' : ''}`}
                  {...checkCard(t.name, tracks.has(t.code), () => setTracks((s) => toggleInSet(s, t.code)))}
                >
                  <div>
                    <div className="oname">{t.name}</div>
                    <div className="odesc">{t.desc}</div>
                  </div>
                  <div className="radio" />
                  {tracks.has(t.code) ? <input type="hidden" name="educationTracks" value={t.code} /> : null}
                </div>
              ))}
            </div>
          </div>

          <div className="mkt-wiz-nav-row">
            <span />
            <button type="button" className="mkt-pill" disabled={!step1Valid} onClick={() => setStep(2)}>
              Continuer →
            </button>
          </div>
        </section>

        {/* ---------------- Étape 2 — Modules ---------------- */}
        <section className="mkt-wiz-panel" style={{ display: step === 2 ? undefined : 'none' }}>
          <span className="mkt-wiz-eyebrow">2 · Vos modules</span>
          <h1 className="mkt-display">Composez votre formule</h1>
          <p className="sub">
            Activez au moins un module pour démarrer — vous pourrez en ajouter ou en retirer depuis votre espace admin
            quand vous voulez.
          </p>

          <div className="mkt-wiz-step2-grid">
            <div>
              {MODULES.map((m) => (
                <div
                  key={m.code}
                  className={`mkt-wiz-module-card ${modules.has(m.code) ? 'on' : ''}`}
                  {...checkCard(`${m.name}, ${fmt(m.price)} par an`, modules.has(m.code), () => setModules((s) => toggleInSet(s, m.code)))}
                >
                  <div className="icon">{m.icon}</div>
                  <div className="mbody">
                    <div className="mname">{m.name}</div>
                    <div className="mdesc">{m.desc}</div>
                    <div className="mprice">{fmt(m.price)} / an</div>
                  </div>
                  <div className="check">✓</div>
                  {modules.has(m.code) ? <input type="hidden" name="modules" value={m.code} /> : null}
                </div>
              ))}

              <div className="mkt-wiz-parent-panel">
                <div className="icon">👨‍👩‍👧</div>
                <div className="mbody">
                  <div className="ptitle">
                    Espace Parent <span className="mkt-wiz-badge-free">Inclus, 0 F pour vous</span>
                  </div>
                  <div className="pdesc">
                    Chaque famille suit les notes et la présence de son enfant pour <b>{fmt(PARENT_PORTAL_PRICE)}/an par enfant</b>, réglés directement
                    par elle en Mobile Money — aucun coût pour votre établissement. Inclus dans toutes les inscriptions.
                  </div>
                </div>
              </div>
            </div>

            <aside className="mkt-wiz-summary">
              <span className="mkt-wiz-trial-badge">🎁 30 jours gratuits sur tous les modules choisis</span>
              <h3 className="mkt-display">Ce que vous activez</h3>
              <ul className="mkt-wiz-benefits">
                {benefits.length === 0 ? (
                  <li className="empty">Cochez un module pour voir ce qu&apos;il débloque.</li>
                ) : (
                  benefits.map((b) => (
                    <li key={b}>
                      <span className="tick">✓</span>
                      {b}
                    </li>
                  ))
                )}
              </ul>
              <h4 className="mkt-wiz-summary-sub">Récapitulatif</h4>
              {modules.size === 0 ? (
                <div className="mkt-wiz-sline empty">Aucun module sélectionné</div>
              ) : (
                MODULES.filter((m) => modules.has(m.code)).map((m) => (
                  <div key={m.code} className="mkt-wiz-sline">
                    <span>{m.name}</span>
                    <span className="sprice">{fmt(m.price)}</span>
                  </div>
                ))
              )}
              <div className="mkt-wiz-sline free">
                <span>Espace Parent (payé par les familles)</span>
                <span className="sprice">0 F</span>
              </div>
              <div className="mkt-wiz-stotal">
                <span className="tl">Total / an</span>
                <span className="tv">{fmt(total)}</span>
              </div>
              <p className="mkt-wiz-trial-note">
                Aucun prélèvement avant le 31ᵉ jour : testez chaque module choisi en conditions réelles, sans
                engagement ni carte bancaire.
              </p>
            </aside>
          </div>

          <div className="mkt-wiz-nav-row">
            <button type="button" className="mkt-ghost" onClick={() => setStep(1)}>
              ← Retour
            </button>
            <button type="button" className="mkt-pill" disabled={!step2Valid} onClick={() => setStep(3)}>
              Continuer →
            </button>
          </div>
        </section>

        {/* ---------------- Étape 3 — Compte administrateur ---------------- */}
        <section className="mkt-wiz-panel" style={{ display: step === 3 ? undefined : 'none' }}>
          <span className="mkt-wiz-eyebrow">3 · Votre accès administrateur</span>
          <h1 className="mkt-display">Créez votre compte</h1>
          <p className="sub">
            C&apos;est vous qui administrerez l&apos;établissement au départ — vous pourrez inviter votre équipe dès
            votre première connexion.
          </p>

          <div className="mkt-wiz-grid2">
            <label className="mkt-wiz-field">
              <span className="lbl">
                Nom <span className="req">*</span>
              </span>
              <input type="text" name="lastName" value={fields.lastName} onChange={(e) => setField('lastName', e.target.value)} required />
              {err.lastName ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.lastName[0]}</p> : null}
            </label>
            <label className="mkt-wiz-field">
              <span className="lbl">
                Prénom <span className="req">*</span>
              </span>
              <input type="text" name="firstName" value={fields.firstName} onChange={(e) => setField('firstName', e.target.value)} required />
              {err.firstName ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.firstName[0]}</p> : null}
            </label>
          </div>

          <label className="mkt-wiz-field">
            <span className="lbl">
              Téléphone <span className="req">*</span>
            </span>
            <input type="tel" name="phone" placeholder="Ex. 07 00 00 00 00" value={fields.phone} onChange={(e) => setField('phone', e.target.value)} required />
            <p className="mkt-wiz-hint">Sert à vous joindre et aux paiements Mobile Money.</p>
            {err.phone ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.phone[0]}</p> : null}
          </label>

          <label className="mkt-wiz-field">
            <span className="lbl">
              Email <span className="req">*</span>
            </span>
            <input type="email" name="email" placeholder="vous@etablissement.com" value={fields.email} onChange={(e) => setField('email', e.target.value)} required />
            <p className="mkt-wiz-hint">Vous vous connecterez avec cette adresse : vérifiez-la bien.</p>
            {err.email ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.email[0]}</p> : null}
          </label>

          <div className="mkt-wiz-grid2">
            <label className="mkt-wiz-field">
              <span className="lbl">
                Mot de passe <span className="req">*</span>
              </span>
              <span className="mkt-wiz-pass">
                <input
                  type={voirMdp ? 'text' : 'password'}
                  name="password"
                  value={fields.password}
                  onChange={(e) => setField('password', e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setVoirMdp((v) => !v)}
                  aria-label={voirMdp ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  title={voirMdp ? 'Masquer' : 'Afficher'}
                >
                  {voirMdp ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </span>
              {err.password ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.password[0]}</p> : null}
            </label>
            <label className="mkt-wiz-field">
              <span className="lbl">
                Confirmer <span className="req">*</span>
              </span>
              <span className="mkt-wiz-pass">
                <input
                  type={voirMdp ? 'text' : 'password'}
                  name="confirmPassword"
                  value={fields.confirmPassword}
                  onChange={(e) => setField('confirmPassword', e.target.value)}
                  required
                />
              </span>
              {err.confirmPassword ? <p className="mkt-wiz-hint" style={{ color: '#d1476b' }}>{err.confirmPassword[0]}</p> : null}
            </label>
          </div>

          <div className="mkt-wiz-final-cta">
            🎁 30 jours offerts sur tous les modules activés — vous ne payez rien avant le 31ᵉ jour.
          </div>

          <div className="mkt-wiz-nav-row">
            <button type="button" className="mkt-ghost" onClick={() => setStep(2)}>
              ← Retour
            </button>
            <WizardSubmitButton />
          </div>
        </section>
      </form>
    </div>
  );
}
