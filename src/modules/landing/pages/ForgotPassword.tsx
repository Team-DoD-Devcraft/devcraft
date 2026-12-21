import { Link } from "react-router-dom";
import { AuthLayout } from "../components/AuthLayout";
export function ForgotPassword() {
  return (
    <AuthLayout
      mode="login"
      title="Forgot password"
      subtitle="Password recovery is currently unavailable."
    >
      <Link to="/login">Back to Log in</Link>
    </AuthLayout>
  );
}
