// Home. The map is the next build step; for now this confirms sign-up worked.
import { signOut } from '@/currant/auth';
import { Link, Question, Screen, T, TopBar } from '@/currant/ui/parts';

export default function Home() {
  return (
    <Screen top={<TopBar kind="currant" />}>
      <Question sub="the map with jams near you comes next.">you’re in.</Question>
      <T soft style={{ paddingHorizontal: 24, marginBottom: 16 }}>sign-up is done.</T>
      <Link label="sign out" onPress={() => signOut()} />
    </Screen>
  );
}
