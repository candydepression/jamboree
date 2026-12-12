// Make a jam (start one / offer my place) is a later build step.
import { Question, Screen, TopBar } from '@/currant/ui/parts';

export default function Make() {
  return (
    <Screen top={<TopBar back="map" kind="make a jam" />}>
      <Question sub="start one, or offer your place. this part comes after the jam page.">make a jam</Question>
    </Screen>
  );
}
