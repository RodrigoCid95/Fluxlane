export const verifySession: FXLSockets.Middleware = ({ socket }: FXLSockets.EventArgs) => {
  if (!socket.request.session) {
    console.error("No hay sesión!")
    return false
  }
}