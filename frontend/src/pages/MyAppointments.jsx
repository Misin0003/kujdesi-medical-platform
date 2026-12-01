import { useCallback, useContext, useEffect, useState } from "react";
import { AppContext } from "../context/AppContext";
import axios from "axios";
import { toast } from "react-toastify";
import { groupAppointments } from "../utils/appointmentSections";
import { specialityLabel } from "../utils/specialityLabels";

const months = ["Janar", "Shkurt", "Mars", "Prill", "Maj", "Qershor", "Korrik", "Gusht", "Shtator", "Tetor", "Nëntor", "Dhjetor"];
const formatDate = (value = "") => {
  const [day, month, year] = value.split("_");
  return `${day || ""} ${months[Number(month) - 1] || ""} ${year || ""}`;
};

const MyAppointments = () => {
  const { backendUrl, token } = useContext(AppContext);
  const [appointments, setAppointments] = useState([]);

  const getUserAppointments = useCallback(async () => {
    try {
      const { data } = await axios.get(`${backendUrl}/api/user/appointments`, { headers: { token } });
      if (data.success) setAppointments([...data.appointments].reverse());
      else toast.error(data.message);
    } catch (error) {
      toast.error(error.message);
    }
  }, [backendUrl, token]);

  const cancelAppointment = async (appointmentId) => {
    try {
      const { data } = await axios.post(
        `${backendUrl}/api/user/cancel-appointment`, { appointmentId }, { headers: { token } }
      );
      if (data.success) {
        toast.success(data.message);
        getUserAppointments();
      } else toast.error(data.message);
    } catch (error) {
      toast.error(error.message);
    }
  };

  useEffect(() => { if (token) getUserAppointments(); }, [token, getUserAppointments]);

  const grouped = groupAppointments(appointments);
  const sections = [
    { key: "upcoming", title: "Terminet e ardhshme", items: grouped.upcoming },
    { key: "pending", title: "Terminet aktive për t’u përfunduar", items: grouped.pending },
    { key: "cancelled", title: "Terminet e anuluara", items: grouped.cancelled },
    { key: "completed", title: "Historia e vizitave", items: grouped.completed },
  ];

  return (
    <div className="pb-10">
      <h1 className="mb-8 mt-12 border-b pb-3 text-lg font-medium text-gray-700">Terminet e mia</h1>
      {sections.map(({ key, title, items }) => (
        <section key={key} className="mb-9">
          <h2 className="mb-2 text-base font-semibold text-gray-700">{title} <span className="text-sm font-normal text-gray-500">({items.length})</span></h2>
          {items.length === 0 ? <p className="py-3 text-sm text-gray-500">Nuk ka të dhëna në këtë pjesë.</p> : items.map((item) => (
            <article key={item._id} className="grid grid-cols-[1fr_2fr] gap-4 border-b py-4 sm:flex sm:gap-6">
              <img className="w-36 bg-[#EAEFFF]" src={item.docData?.image} alt={item.docData?.name || "Mjeku"} />
              <div className="flex-1 text-sm text-[#5E5E5E]">
                <p className="text-base font-semibold text-[#262626]">{item.docData?.name}</p>
                <p>{specialityLabel(item.docData?.speciality)}</p>
                <p className="mt-1 font-medium text-[#464646]">Adresa:</p>
                <p>{item.docData?.address?.line1}</p>
                <p>{item.docData?.address?.line2}</p>
                <p className="mt-1"><span className="font-medium text-[#3C3C3C]">Data dhe ora:</span> {formatDate(item.slotDate)} | {item.slotTime}</p>
              </div>
              <div className="flex flex-col justify-end gap-2 text-center text-sm">
                {(key === "upcoming" || key === "pending") && <button onClick={() => cancelAppointment(item._id)} className="rounded border py-2 text-[#696969] transition-all hover:bg-red-600 hover:text-white">Anulo termin</button>}
                {key === "cancelled" && <span className="rounded border border-red-500 py-2 text-red-500">Termini u anulua</span>}
                {key === "completed" && <span className="rounded border border-green-500 py-2 text-green-600">Vizita u përfundua</span>}
              </div>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
};

export default MyAppointments;
