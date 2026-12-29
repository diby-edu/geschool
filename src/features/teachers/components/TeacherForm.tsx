'use client';

import { useActionState, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/field';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent } from '@/components/ui/card';
import { FormSection } from '@/components/ui/form-section';
import { ChoiceCards } from '@/components/ui/choice-cards';
import { SubmitButton } from '@/features/auth/components/SubmitButton';
import { DIPLOMAS, EMPLOYMENT_OPTIONS } from '@/lib/hr';
import type { FormState } from '@/lib/forms';

type Values = Partial<
  Record<
    | 'staffNumber'
    | 'firstName'
    | 'lastName'
    | 'gender'
    | 'birthDate'
    | 'phone'
    | 'email'
    | 'address'
    | 'specialty'
    | 'employmentType'
    | 'status'
    | 'hireDate'
    | 'diploma'
    | 'diplomaDetail'
    | 'minSessions'
    | 'maxSessions'
    | 'hourlyRate',
    string
  >
>;

const TRACK_LABEL: Record<string, string> = {
  GENERAL: 'Enseignement général',
  TECHNIQUE: 'Enseignement technique',
  PROFESSIONNEL: 'Formation professionnelle',
};
const TRACK_ORDER = ['GENERAL', 'TECHNIQUE', 'PROFESSIONNEL'];

export function TeacherForm({
  action,
  defaultValues = {},
  submitLabel,
  subjects = [],
  schoolTracks = [],
  defaultSubjectIds = [],
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaultValues?: Values;
  submitLabel: string;
  /** Les matières de l'école, avec leurs ordres d'enseignement. */
  subjects?: { id: string; name: string; tracks: string[] }[];
  schoolTracks?: string[];
  defaultSubjectIds?: string[];
}) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const v = { ...defaultValues, ...(state.values ?? {}) };
  const err = state.fieldErrors ?? {};

  // Matières à cocher, filtrées par ordre d'enseignement (remarque du 01/11).
  // Les cases d'un autre ordre restent dans le formulaire, seulement masquées.
  const tracks = TRACK_ORDER.filter((t) => schoolTracks.includes(t) && subjects.some((s) => s.tracks.includes(t)));
  const [track, setTrack] = useState(tracks[0] ?? '');
  const [checked, setChecked] = useState<Set<string>>(new Set(defaultSubjectIds));
  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <Card>
      <CardContent>
        <form action={formAction} className="space-y-6">
          {state.error ? <Alert tone="error">{state.error}</Alert> : null}

          <FormSection title="Identité">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Nom" htmlFor="lastName" required errors={err.lastName}>
                <Input id="lastName" name="lastName" defaultValue={v.lastName} required autoFocus />
              </Field>
              <Field label="Prénom" htmlFor="firstName" required errors={err.firstName}>
                <Input id="firstName" name="firstName" defaultValue={v.firstName} required />
              </Field>
              <Field label="Sexe" htmlFor="gender" errors={err.gender}>
                <Select id="gender" name="gender" defaultValue={v.gender ?? ''}>
                  <option value="">—</option>
                  <option value="M">Homme</option>
                  <option value="F">Femme</option>
                </Select>
              </Field>
              <Field label="Date de naissance" htmlFor="birthDate" errors={err.birthDate} hint="Facultatif">
                <Input id="birthDate" name="birthDate" type="date" defaultValue={v.birthDate} />
              </Field>
            </div>
          </FormSection>

          <FormSection title="Coordonnées" hint="Le téléphone sert d’identifiant de connexion (code école + téléphone).">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Téléphone" htmlFor="phone" errors={err.phone} hint="Format local accepté">
                <Input id="phone" name="phone" defaultValue={v.phone} placeholder="01 02 03 04 05" />
              </Field>
              <Field label="E-mail" htmlFor="email" errors={err.email} hint="Facultatif">
                <Input id="email" name="email" type="email" defaultValue={v.email} />
              </Field>
            </div>
            <Field label="Adresse" htmlFor="address" errors={err.address} hint="Facultatif">
              <Input id="address" name="address" defaultValue={v.address} placeholder="Quartier, commune" />
            </Field>
          </FormSection>

          <FormSection title="Poste">
            <ChoiceCards
              name="employmentType"
              legend="Type de contrat"
              // Un enseignant est permanent ou vacataire : les autres contrats
              // ne servent pas pour les enseignants (décision du 2026-10-15).
              options={EMPLOYMENT_OPTIONS.filter((o) => o.code === 'PERMANENT' || o.code === 'HOURLY')}
              defaultValue={v.employmentType === 'HOURLY' ? 'HOURLY' : 'PERMANENT'}
              required
              error={err.employmentType}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Matricule" htmlFor="staffNumber" required errors={err.staffNumber}>
                <Input id="staffNumber" name="staffNumber" defaultValue={v.staffNumber} required />
              </Field>
              <Field
                label="Taux horaire propre (F CFA)"
                htmlFor="hourlyRate"
                errors={err.hourlyRate}
                hint="Vacataire : son taux à l’heure. Permanent : le taux de ses heures supplémentaires. Vide = le taux de l’école."
              >
                <Input id="hourlyRate" name="hourlyRate" inputMode="decimal" defaultValue={v.hourlyRate} placeholder="Taux de l’école" />
              </Field>
              <Field label="Date de prise de fonction" htmlFor="hireDate" errors={err.hireDate} hint="Facultatif">
                <Input id="hireDate" name="hireDate" type="date" defaultValue={v.hireDate} />
              </Field>
              <Field label="Statut" htmlFor="status" errors={err.status}>
                <Select id="status" name="status" defaultValue={v.status ?? 'ACTIVE'}>
                  <option value="ACTIVE">Actif</option>
                  <option value="ON_LEAVE">En congé</option>
                  <option value="SUSPENDED">Suspendu</option>
                  <option value="LEFT">Parti</option>
                </Select>
              </Field>
            </div>
          </FormSection>

          {subjects.length > 0 ? (
            <FormSection
              title="Matières enseignées (spécialité)"
              hint="Ses spécialités : elles s’affichent partout à côté de son nom, et la grille d’affectation le propose en premier pour ces matières."
            >
              <Field label="Ordre d’enseignement" htmlFor="subjectTrack">
                <Select id="subjectTrack" value={track} onChange={(e) => setTrack(e.target.value)}>
                  {tracks.map((t) => (
                    <option key={t} value={t}>
                      {TRACK_LABEL[t] ?? t}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid gap-2 sm:grid-cols-2">
                {subjects.map((s) => (
                  <label
                    key={s.id}
                    className={`${s.tracks.includes(track) ? 'flex' : 'hidden'} cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm`}
                    style={checked.has(s.id) ? { borderColor: 'var(--color-brand)', backgroundColor: 'var(--color-brand-muted)' } : undefined}
                  >
                    <input type="checkbox" name="subjectIds" value={s.id} checked={checked.has(s.id)} onChange={() => toggle(s.id)} />
                    {s.name}
                  </label>
                ))}
              </div>
              <p className="text-xs text-[color:var(--muted-foreground)]">
                {checked.size === 0 ? 'Aucune matière cochée.' : `${checked.size} matière${checked.size > 1 ? 's' : ''} cochée${checked.size > 1 ? 's' : ''}.`}
              </p>
            </FormSection>
          ) : null}

          <FormSection title="Formation">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Diplôme" htmlFor="diploma" errors={err.diploma} hint="Le plus élevé obtenu">
                <Select id="diploma" name="diploma" defaultValue={v.diploma ?? ''}>
                  <option value="">— Sélectionner —</option>
                  {DIPLOMAS.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Précision du diplôme" htmlFor="diplomaDetail" errors={err.diplomaDetail} hint="Ex. Licence en mathématiques">
                <Input id="diplomaDetail" name="diplomaDetail" defaultValue={v.diplomaDetail} />
              </Field>
            </div>

            {/*
              Service hebdomadaire : le plafond alerte sur la grille d'affectation
              AVANT la génération de l'emploi du temps. Laisser vide si l'école
              ne fixe pas de borne.
            */}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Service minimum"
                htmlFor="minSessions"
                errors={err.minSessions}
                hint="En séances par semaine. Vide = pas de minimum."
              >
                <Input id="minSessions" name="minSessions" type="number" min="0" max="60" defaultValue={v.minSessions} placeholder="—" />
              </Field>
              <Field
                label="Service maximum"
                htmlFor="maxSessions"
                errors={err.maxSessions}
                hint="Alerte si les affectations le dépassent."
              >
                <Input id="maxSessions" name="maxSessions" type="number" min="0" max="60" defaultValue={v.maxSessions} placeholder="—" />
              </Field>
            </div>
          </FormSection>

          <div className="pt-1">
            <SubmitButton>{submitLabel}</SubmitButton>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
