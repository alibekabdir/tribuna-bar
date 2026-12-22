import Link from "next/link";
import { Icon } from "@/components/icons";
import { whatsappLink } from "@/lib/links";
import { getSettings } from "@/lib/settings";

export default async function Home() {
  const s = await getSettings();
  return (
    <div className="home">
      <div className="home-photo" style={s.zonePhotos.trib ? { backgroundImage: `url("${s.zonePhotos.trib}")` } : undefined}>
        <img src="/brand/logo-cream.svg" alt="TRIBUNA BAR" width={132} height={73} />
      </div>
      <div className="home-head">
        <h1>Твоё место на трибуне</h1>
        <p>Выбирай событие и занимай место</p>
      </div>
      <nav className="bricks" aria-label="Разделы сайта">
        <Link className="brick b-afisha" href="/afisha"><Icon name="afisha" />Афиша</Link>
        <Link className="brick b-menu" href="/menu"><Icon name="menu" />Меню</Link>
        <Link className="brick b-address" href="/address"><Icon name="pin" />Адрес</Link>
        <a className="brick b-wa" href={whatsappLink(s)} target="_blank" rel="noopener"><Icon name="chat" />WhatsApp</a>
      </nav>
    </div>
  );
}
