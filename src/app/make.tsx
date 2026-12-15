// Make a jam (start one / offer my place) is build step 5. For now it says so.
import { Gap, Line, Name, Page, TopBar } from '@/currant/ui/parts';

export default function Make() {
  return (
    <Page top={<TopBar back="home" />}>
      <Name>make a jam</Name>
      <Gap />
      <Line>start one, or offer your place. this part is built next.</Line>
    </Page>
  );
}
