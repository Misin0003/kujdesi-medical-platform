import { useContext, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { AppContext } from "../context/AppContext";
import { specialityLabel } from "../utils/specialityLabels";

export default function SymptomChatbot() {
  const { backendUrl } = useContext(AppContext);
  const [message, setMessage] = useState("");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const ask = async (event) => {
    event.preventDefault();
    if (!message.trim() || loading) return;
    setLoading(true);
    try {
      const { data } = await axios.post(`${backendUrl}/api/user/chatbot`, { message });
      if (data.success) setResult(data);
    } catch {
      setResult({ reply: "Nuk mundëm ta përpunojmë kërkesën. Ju lutemi provoni përsëri." });
    } finally { setLoading(false); }
  };

  const suggested = result?.doctors?.length ? result.doctors : (result?.alternatives || []);
  const hasMatchingDoctors = Boolean(result?.doctors?.length);

  return (
    <section className="my-14 rounded-2xl border border-[#d9e5ff] bg-[#f7f9ff] p-6 sm:p-8">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Asistenti Kujdesi</p>
        <h2 className="mt-2 text-2xl font-semibold text-gray-800">Gjeni mjekun e duhur</h2>
        <p className="mt-2 text-sm leading-6 text-gray-600">Përshkruani simptomat për të parë një specializim të mundshëm dhe mjekët e disponueshëm. Sugjerimi nuk është diagnozë dhe nuk zëvendëson këshillën e mjekut.</p>
      </div>
      <form onSubmit={ask} className="mt-5 flex flex-col gap-3 sm:flex-row">
        <input value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} placeholder="P.sh. kam dhimbje koke…" className="min-w-0 flex-1 rounded-lg border border-gray-300 bg-white px-4 py-3 outline-primary" aria-label="Përshkruani simptomat" />
        <button disabled={loading} className="rounded-lg bg-primary px-6 py-3 font-medium text-white disabled:opacity-60">{loading ? "Po kërkojmë…" : "Gjej mjekun"}</button>
      </form>
      {result && <div className="mt-5" aria-live="polite">
        <p className="text-gray-700">{result.reply}</p>
        {result.speciality && <p className="mt-2 font-semibold text-gray-800">Specializimi i sugjeruar: {specialityLabel(result.speciality)}</p>}
        {result.speciality && suggested.length > 0 && !hasMatchingDoctors && <p className="mt-3 text-sm text-gray-600">Nuk ka termine të lira të verifikuara për këtë specializim. Këta mjekë të tjerë kanë orare të lira:</p>}
        {result.speciality && suggested.length > 0 && <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {suggested.map((doctor) => <Link key={doctor._id} to={`/appointment/${doctor._id}`} className="flex items-center gap-3 rounded-xl border bg-white p-3 hover:border-primary">
            <img src={doctor.image} alt="" className="h-14 w-14 rounded-lg bg-[#eaefff] object-cover" />
            <span><span className="block font-medium text-gray-800">{doctor.name}</span><span className="block text-xs text-gray-500">{specialityLabel(doctor.speciality)}</span><span className="block text-xs text-green-600">{doctor.availableSlots.reduce((count, day) => count + day.slots.length, 0)} termine të lira të verifikuara</span><span className="mt-1 block text-xs text-gray-500">{doctor.availableSlots.flatMap((day) => day.slots.slice(0, 2).map((slot) => `${day.day}.${day.month} · ${slot.time}`)).slice(0, 2).join(" | ")}</span></span>
          </Link>)}
        </div>}
        {result.speciality && suggested.length === 0 && <p className="mt-3 text-sm text-gray-600">Nuk u gjet mjek me termin të lirë të verifikuar për këtë specializim ose alternativa.</p>}
      </div>}
    </section>
  );
}
