import React from 'react';
import imagem from '../../assets/imgs/chatImgFinish.png';

const App: React.FC<{ confirmar: () => void; cancelar: () => void }> = ({ confirmar, cancelar }) => (
  <>
    <div className="chatFinish">
      <img src={imagem} />
      <h3>Marcar serviço como concluído?</h3>
      <div className="chatActions">
        <button className="btnConfirmar" onClick={confirmar}>Confirmar</button>
        <button className="btnCancelar" onClick={cancelar}>Cancelar</button>
      </div>
    </div>
  </>
);

export default App;
