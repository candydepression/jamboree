// Make a jam (start one / offer my place / repeats) is built after its sample is ok'd.
import { BigWord, Screen, TopBar, Words } from '@/currant/ui/parts';

export default function Make() {
  return (
    <Screen top={<TopBar back="tonight" kind="make a jam" />}>
      <BigWord>make a jam</BigWord>
      <Words soft>start one, or offer your place. this part is built next.</Words>
    </Screen>
  );
}
