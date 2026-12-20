import { verifySession } from "./middlewares"

@Namespace('chat')
@Middlewares({ before: [verifySession] })
export class IndexController {
  @Service('MiServicio') model: Services<'MiServicio'>

  constructor(private namespace: IO) { }

  @On('connect')
  public join({ socket }: FXLSockets.EventArgs): void {
    const { user_name, full_name } = socket.request.session.user
    socket.broadcast.emit('join', { user_name, full_name })
  }

  @On('message')
  public message({ data: message, socket }: FXLSockets.EventArgs<string>): void {
    const { user_name } = socket.request.session.user
    this.namespace.emit('message', { user_name, message })
  }

  @On('disconnect')
  public leave({ socket }: FXLSockets.EventArgs): void {
    const { user_name, full_name } = socket.request.session.user
    socket.broadcast.emit('leave', { user_name, full_name })
  }
}