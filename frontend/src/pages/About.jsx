import React from "react";
import { assets } from "../assets/assets";

const About = () => {
  return (
    <div>
      <div className="text-center text-2xl pt-10 text-[#707070]">
        <p>
          RRETH <span className="text-gray-700 font-semibold">NESH</span>
        </p>
      </div>

      <div className="my-10 flex flex-col md:flex-row gap-12">
        <img
          className="w-full md:max-w-[360px]"
          src={assets.about_image}
          alt=""
        />
        <div className="flex flex-col justify-center gap-6 md:w-2/4 text-sm text-gray-600">
          <p>
            Mirë se vini në Kujdesi, platforma juaj për menaxhimin
            e nevojave shëndetësore në mënyrë të thjeshtë dhe efikase. Në
            Te Kujdesi, ne i kuptojmë sfidat me të cilat përballen individët kur
            bëhet fjalë për caktimin e termineve mjekësore dhe menaxhimin e të
            dhënave shëndetësore.
          </p>
          <p>
            Kujdesi është e përkushtuar ndaj shërbimeve shëndetësore
            shëndetësore. Ne punojmë vazhdimisht për të përmirësuar platformën
            tonë, duke integruar risitë më të fundit për të rritur përvojën e
            përdoruesit dhe për të ofruar shërbime cilësore. Qoftë për
            rezervimin e terminit tuaj të parë apo për menaxhimin e kujdesit të
            vazhdueshëm, Kujdesi është këtu për t’ju mbështetur në çdo hap.
          </p>
          <b className="text-gray-800">Vizioni Ynë</b>
          <p>
            Vizioni ynë në Kujdesi është të krijojmë një përvojë shëndetësore
            të pandërprerë për çdo përdorues. Ne synojmë të lidhim pacientët me
            profesionistët e shëndetësisë, duke e bërë më të lehtë dhe më të
            shpejtë qasjen në kujdesin e nevojshëm, në kohën e duhur.
          </p>
        </div>
      </div>

      <div className="text-xl my-4">
        <p>
          PSE{" "}
          <span className="text-gray-700 font-semibold">TË NA ZGJIDHNI</span>
        </p>
      </div>

      <div className="flex flex-col md:flex-row mb-20">
        <div className="border px-10 md:px-16 py-8 sm:py-16 flex flex-col gap-5 text-[15px] hover:bg-primary hover:text-white transition-all duration-300 text-gray-600 cursor-pointer">
          <b>EFIKASITETI:</b>
          <p>
            Planifikim i thjeshtuar i termineve që përshtatet me stilin tuaj të
            ngarkuar të jetesës.
          </p>
        </div>

        <div className="border px-10 md:px-16 py-8 sm:py-16 flex flex-col gap-5 text-[15px] hover:bg-primary hover:text-white transition-all duration-300 text-gray-600 cursor-pointer">
          <b>KOMODITETI:</b>
          <p>
            Qasje në një rrjet profesionistësh shëndetësorë të besuar në zonën
            tuaj.
          </p>
        </div>

        <div className="border px-10 md:px-16 py-8 sm:py-16 flex flex-col gap-5 text-[15px] hover:bg-primary hover:text-white transition-all duration-300 text-gray-600 cursor-pointer">
          <b>PERSONALIZIMI:</b>
          <p>
            Rekomandime dhe kujtesa të përshtatura për t’ju ndihmuar të qëndroni
            në kontroll të shëndetit tuaj.
          </p>
        </div>
      </div>
    </div>
  );
};

export default About;
