import { verifySession, verifyNotSession } from './middlewares'
import { v4, v5 } from 'uuid'

export class IndexController {
  @Service('MiServicio')
  private model: Services<'MiServicio'>

  @Before([verifySession])
  @View('/')
  public index: string = 'index'

  @Before([verifyNotSession])
  @View('/login', { title: 'Iniciar sesión' })
  public login: string = 'login'

  @Before([verifyNotSession])
  @View('/register', { title: 'Registrarse' })
  public register: string = 'register'
  
  @Before([verifyNotSession])
  @Post('/login')
  public async logIn(req: FXLHTTP.Request<Chat.SessionData>, res: FXLHTTP.Response): Promise<void> {
    const { user_name, password } = req.body
    const result = await emitToWorker<User.Result | undefined>('api.users:findByUserName', user_name)
    if (result) {
      const { uuid } = result
      const hash: string = v5(password, uuid)
      if (result.hash_password === hash) {
        req.session.user = result
        res.status(200).json(true)
      } else {
        res.status(200).json(false)
      }
    } else {
      res.status(200).json(false)
    }
  }

  @Before([verifyNotSession])
  @Post('/register')
  public newUser(req: FXLHTTP.Request, res: FXLHTTP.Response): void {
    const { user_name, full_name, password } = req.body
    const uuid: string = v4()
    const hash_password: string = v5(password, uuid)
    this.model.createUser({
      uuid,
      user_name,
      full_name,
      hash_password
    })
    res.status(200).json(true)
  }
  
  @Get('/logout')
  public logout(req: FXLHTTP.Request, res: FXLHTTP.Response) {
    req.session.destroy((): void => res.redirect('/login'))
  }
}