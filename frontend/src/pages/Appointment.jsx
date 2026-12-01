import { useContext, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import { AppContext } from "../context/AppContext";
import { assets } from "../assets/assets";
import RelatedDoctors from "../components/RelatedDoctors";
import { specialityLabel } from "../utils/specialityLabels";

const daysOfWeek = ["DIE", "HËN", "MAR", "MËR", "ENJ", "PRE", "SHT"];
const localTime = (instant) => new Intl.DateTimeFormat("sq-XK", {
  hour: "2-digit", minute: "2-digit", timeZone: "Europe/Belgrade",
}).format(new Date(instant));

const Appointment = () => {
  const { docId } = useParams();
  const { doctors, backendUrl, token, getDoctosData } = useContext(AppContext);
  const [docInfo, setDocInfo] = useState(null);
  const [docSlots, setDocSlots] = useState([]);
  const [slotIndex, setSlotIndex] = useState(0);
  const [slotTime, setSlotTime] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    setDocInfo(doctors.find((doctor) => doctor._id === docId) || null);
  }, [doctors, docId]);

  useEffect(() => {
    if (!docInfo) return;
    let active = true;
    setLoadingSlots(true);
    setSlotTime("");
    axios.get(`${backendUrl}/api/user/available-slots/${docId}`)
      .then(({ data }) => {
        if (!active) return;
        if (data.success) setDocSlots(data.days);
        else {
          setDocSlots([]);
          toast.error(data.message || "Disponueshmëria nuk u verifikua.");
        }
      })
      .catch(() => {
        if (active) {
          setDocSlots([]);
          toast.error("Disponueshmëria nuk u verifikua. Provoni përsëri.");
        }
      })
      .finally(() => { if (active) setLoadingSlots(false); });
    return () => { active = false; };
  }, [backendUrl, docId, docInfo]);

  const bookAppointment = async () => {
    if (!token) {
      toast.warning("Kyçuni për të rezervuar termin");
      navigate("/login");
      return;
    }
    const selectedDay = docSlots[slotIndex];
    if (!selectedDay || !slotTime) {
      toast.warning("Zgjidhni datën dhe orarin e lirë.");
      return;
    }
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/book-appointment`,
        { docId, slotDate: selectedDay.dateKey, slotTime },
        { headers: { token } }
      );
      if (data.success) {
        toast.success(data.message);
        await getDoctosData();
        navigate("/my-appointments");
      } else toast.error(data.message);
    } catch (error) {
      toast.error(error.response?.data?.message || error.message);
    }
  };

  if (!docInfo) return null;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row">
        <img className="w-full rounded-lg bg-primary sm:max-w-72" src={docInfo.image} alt={docInfo.name} />
        <div className="mx-2 mt-[-80px] flex-1 rounded-lg border border-[#ADADAD] bg-white p-8 py-7 sm:mx-0 sm:mt-0">
          <p className="flex items-center gap-2 text-3xl font-medium text-gray-700">
            {docInfo.name}<img className="w-5" src={assets.verified_icon} alt="Mjek i verifikuar" />
          </p>
          <div className="mt-1 flex items-center gap-2 text-gray-600">
            <p>{docInfo.degree} - {specialityLabel(docInfo.speciality)}</p>
            <span className="rounded-full border px-2 py-0.5 text-xs">{docInfo.experience}</span>
          </div>
          <p className="mt-3 flex items-center gap-1 text-sm font-medium text-[#262626]">Rreth mjekut <img className="w-3" src={assets.info_icon} alt="" /></p>
          <p className="mt-1 max-w-[700px] text-sm text-gray-600">{docInfo.about}</p>
        </div>
      </div>

      <div className="mt-8 font-medium text-[#565656] sm:ml-72 sm:pl-4">
        <p>Oraret e lira (ora e Kosovës)</p>
        {loadingSlots ? <p className="mt-4 text-sm text-gray-500">Po kontrollohen oraret…</p> : (
          <>
            {docSlots.length === 0 && <p className="mt-4 text-sm text-gray-500">Nuk ka termine të lira të verifikuara për momentin.</p>}
            <div className="mt-4 flex w-full items-center gap-3 overflow-x-auto">
              {docSlots.map((day, index) => (
                <button type="button" onClick={() => { setSlotIndex(index); setSlotTime(""); }} key={day.dateKey}
                  className={`min-w-16 rounded-full py-6 text-center ${slotIndex === index ? "bg-primary text-white" : "border border-[#DDDDDD]"}`}>
                  <span className="block">{daysOfWeek[day.weekday]}</span><span>{day.day}</span>
                </button>
              ))}
            </div>
            <div className="mt-4 flex w-full items-center gap-3 overflow-x-auto">
              {docSlots[slotIndex]?.slots.map((slot) => (
                <button type="button" onClick={() => setSlotTime(slot.time)} key={slot.time}
                  className={`shrink-0 rounded-full px-5 py-2 text-sm font-light ${slot.time === slotTime ? "bg-primary text-white" : "border border-[#B4B4B4] text-[#555]"}`}>
                  {localTime(slot.instant)}
                </button>
              ))}
            </div>
            <button type="button" onClick={bookAppointment} disabled={!slotTime || loadingSlots}
              className="my-6 rounded-full bg-primary px-20 py-3 text-sm font-light text-white disabled:cursor-not-allowed disabled:opacity-50">
              Rezervo termin falas
            </button>
          </>
        )}
      </div>
      <RelatedDoctors speciality={docInfo.speciality} docId={docId} />
    </div>
  );
};

export default Appointment;
