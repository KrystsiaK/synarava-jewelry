import { adminLogoutAction } from "@/app/admin/login/actions";
import { AdminIcon } from "@/components/admin/shared/admin-icons";

export function LogoutForm() {
  return (
    <form data-component="LogoutForm" action={adminLogoutAction}>
      <button
        type="submit"
        className="adm-menu-footer__action"
      >
        <AdminIcon name="signOut" size={17} />
        Log out
      </button>
    </form>
  );
}
