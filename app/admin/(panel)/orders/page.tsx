import { redirect } from "next/navigation";
import { OrdersBoard } from "@/components/admin/OrdersBoard";
import { currentStaff, hasRole } from "@/lib/auth";
import { listOrders } from "@/lib/orders";

export default async function OrdersPage() {
  if (!hasRole((await currentStaff())!, "hall_admin", "staff")) redirect("/admin");
  return (
    <>
      <h1>Заказы по местам</h1>
      <p className="muted small">Касса iiko ещё не подключена: принятый заказ пробейте в кассе вручную.</p>
      <OrdersBoard initial={await listOrders()} />
    </>
  );
}
