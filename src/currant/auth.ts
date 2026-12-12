// Sign-up and sign-in: phone number -> text code -> name + birth year. That's all (Sido, Dec 11):
// what you play is set later on your profile, and the neighborhood is asked when you make a jam.
// Decided Nov 21: phone only for now; Google and Apple come later together.
import { db } from './client';
import { CurrantFail, readError } from './errors';

type Res = { error: { message: string } | null };
const check = ({ error }: Res) => {
  if (error) throw new CurrantFail(readError(error));
};

/**
 * Turn what someone typed into the +1 form the text service needs. US numbers only for now
 * (Seattle launch). Returns null when it can't be a US number.
 */
export function usPhone(typed: string): string | null {
  let d = typed.replace(/\D/g, '');
  if (d.length === 11 && d.startsWith('1')) d = d.slice(1);
  if (d.length !== 10 || /^[01]/.test(d)) return null;
  return `+1${d}`;
}

/** "+12065550142" -> "+1 206 555 0142", as the code screen shows it. */
export const showPhone = (e164: string) =>
  e164.replace(/^\+1(\d{3})(\d{3})(\d{4})$/, '+1 $1 $2 $3');

export async function sendCode(phone: string) {
  check(await db.auth.signInWithOtp({ phone, options: { shouldCreateUser: true } }));
}

export async function checkCode(phone: string, code: string) {
  check(await db.auth.verifyOtp({ phone, token: code.replace(/\D/g, ''), type: 'sms' }));
}

export const signOut = () => db.auth.signOut();

/** Test web build only (EXPO_PUBLIC_TEST_MODE=1): step in as a made-up person from seed.sql, no text code. */
export const isTestBuild = process.env.EXPO_PUBLIC_TEST_MODE === '1';
export const testPeople = ['maya', 'jo', 'ana', 'dev', 'lee', 'rio'] as const;
export async function signInAsTestPerson(who: (typeof testPeople)[number]) {
  check(await db.auth.signInWithPassword({
    email: `${who}@test.currant.app`,
    password: process.env.EXPO_PUBLIC_TEST_PASSWORD ?? '',
  }));
}

/** Step 3: name (as typed) and birth year (private, only ever turned into "21+"). */
export async function saveNameAndYear(me: string, name: string, birthYear: number | null) {
  check(await db.from('profiles').update({ name: name.trim() }).eq('id', me));
  check(await db.from('profile_private').update({ birth_year: birthYear }).eq('user_id', me));
}

/** A birth year that makes sense: someone 13 to 110 years old. */
export function okBirthYear(y: number, now = new Date()): boolean {
  const age = now.getFullYear() - y;
  return Number.isInteger(y) && age >= 13 && age <= 110;
}

/** On your profile (not sign-up): what you play. The first one is your main unless you pick another. */
export async function saveInstruments(me: string, ids: number[], mainId: number | null) {
  check(await db.from('profile_instruments').delete().eq('user_id', me));
  if (ids.length === 0) return;
  const main = mainId != null && ids.includes(mainId) ? mainId : ids[0];
  check(
    await db
      .from('profile_instruments')
      .insert(ids.map((id) => ({ user_id: me, instrument_id: id, is_main: id === main }))),
  );
}

/** Settings: set your own neighborhood from location. Shown on your profile once set. */
export async function setAreaFromLocation(lat: number, lng: number): Promise<string> {
  const { data, error } = await db.rpc('set_my_area', { p_lat: lat, p_lng: lng });
  if (error) throw new CurrantFail(readError(error));
  return data as string;
}

/** Settings: set your neighborhood from the list. Uses its center point. */
export async function setAreaFromList(area: { lat: number; lng: number }) {
  return setAreaFromLocation(area.lat, area.lng);
}

/** Which sign-up step a signed-in person still needs (null = done, show the map). */
export async function nextSignUpStep(me: string): Promise<'name' | null> {
  const { data, error } = await db.from('profiles').select('name').eq('id', me).single();
  if (error) throw new CurrantFail(readError(error));
  return data.name?.trim() ? null : 'name';
}
