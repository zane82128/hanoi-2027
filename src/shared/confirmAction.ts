import { closeDialog } from './motion'

export function confirmAction(message: string, destructive = true): Promise<boolean> {
  const openDialog = document.querySelector<HTMLDialogElement>('.trip-confirm-dialog[open]')
  if (openDialog) return Promise.resolve(false)

  return new Promise(resolve => {
    const dialog = document.createElement('dialog')
    dialog.className = 'trip-edit-dialog motion-dialog trip-confirm-dialog'
    dialog.setAttribute('aria-label', destructive ? '確認操作' : '確認付款')
    const content = document.createElement('section')
    content.className = 'trip-edit-sheet'
    const heading = document.createElement('h2')
    heading.textContent = destructive ? '確認操作' : '確認付款'
    const description = document.createElement('p')
    description.textContent = message
    const actions = document.createElement('div')
    actions.className = 'actions'

    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'map'
    cancel.textContent = '取消'
    const accept = document.createElement('button')
    accept.type = 'button'
    accept.className = destructive ? 'button trip-confirm-danger' : 'button'
    accept.textContent = '確認'
    const previousFocus = document.activeElement
    let accepted = false
    let closing = false
    const finish = (choice: boolean) => {
      if (closing) return
      closing = true
      accepted = choice
      closeDialog(dialog)
    }

    cancel.addEventListener('click', () => finish(false))
    accept.addEventListener('click', () => finish(true))
    dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false) })
    dialog.addEventListener('close', () => {
      dialog.remove()
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true })
      resolve(accepted)
    }, { once: true })
    actions.append(cancel, accept)
    content.append(heading, description, actions)
    dialog.append(content)
    document.body.append(dialog)
    dialog.showModal()
    cancel.focus()
  })
}
