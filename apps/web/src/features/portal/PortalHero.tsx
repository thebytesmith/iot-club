import {
  DEFAULT_HOME_PAGE_CONFIG,
  type HomePageConfigDto,
} from "@iot-club/shared";
import arduinoImg from "../../assets/portal/arduino_uno.webp";
import blueBg from "../../assets/portal/blue_bg.webp";
import multimeterImg from "../../assets/portal/multimeter.webp";
import tornPageImg from "../../assets/portal/torn_page.webp";

export function PortalHero({ hero }: { hero: HomePageConfigDto["hero"] }) {
  const eyebrow = hero.eyebrow.trim() || DEFAULT_HOME_PAGE_CONFIG.hero.eyebrow;
  const titleTop =
    hero.titleTop.trim() || DEFAULT_HOME_PAGE_CONFIG.hero.titleTop;
  const titleBottom =
    hero.titleBottom.trim() || DEFAULT_HOME_PAGE_CONFIG.hero.titleBottom;

  return (
    <section
      id="home"
      tabIndex={-1}
      className="portal-hero"
      aria-labelledby="home-heading"
    >
      <div className="portal-hero__blue-stage">
        <img
          src={blueBg}
          alt=""
          className="portal-hero__blue-bg"
          aria-hidden="true"
          draggable={false}
        />

        <div
          className="portal-hero__prop portal-hero__prop--multimeter"
          aria-hidden="true"
        >
          <img src={multimeterImg} alt="" draggable={false} />
        </div>
        <div
          className="portal-hero__prop portal-hero__prop--arduino"
          aria-hidden="true"
        >
          <img src={arduinoImg} alt="" draggable={false} />
        </div>

        <div className="portal-hero__content">
          <p className="portal-hero__eyebrow">{eyebrow}</p>

          <h1 id="home-heading" className="portal-hero__title">
            <span className="portal-hero__title-top">{titleTop}</span>
            <span className="portal-hero__title-bottom">{titleBottom}</span>
          </h1>
        </div>

        <div className="portal-torn-edge" aria-hidden="true">
          <img
            src={tornPageImg}
            alt=""
            className="portal-torn-edge__img"
            draggable={false}
          />
        </div>
      </div>

    </section>
  );
}
