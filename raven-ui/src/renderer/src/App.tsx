import ravenIcon from '../../../resources/icon.svg'

const menuLabels = ['File', 'Edit', 'View', 'Help']

function App(): React.JSX.Element {
  const usesTrafficLights = navigator.platform.startsWith('Mac')

  return (
    <>
      <header className={usesTrafficLights ? 'title-bar title-bar--mac' : 'title-bar'}>
        <div className="title-bar__content">
          <img src={ravenIcon} width={22} height={22} alt="" draggable={false} />
          <div className="title-bar__menu" role="group" aria-label="Application menu">
            {menuLabels.map((label) => (
              <button key={label} type="button">
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>
      <main className="workspace" aria-label="Workspace" />
    </>
  )
}

export default App
