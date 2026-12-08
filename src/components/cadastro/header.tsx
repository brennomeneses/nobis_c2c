import React from 'react';
import logo from '../assets/logos/nobis_horizontal.png';
import { Link } from 'react-router-dom';

const App: React.FC = () => {
  const url = window.location.href;
  const pdCode = url.split('/cadastro/')[1];

  return (
  <>
      <div className='header cadastroHeader'>
        <img className='logo' src={logo} />
        {pdCode ? (
          <>
            <div style={{ display: "flex", alignItems: "center", flexDirection: "column" }}>
              <h2 className='tituloCadastro'>Cadastro de Prestador</h2>
              <p>Código do Projeto: {pdCode} </p>
              <p style={{ fontSize: '1rem' }}>Já possui conta? <Link to={`/login/${pdCode}`}>Faça Login</Link></p>
            </div>
            </>
            ) : (
            <>
              <h2 className='tituloCadastro'>Cadastro de prestador/cliente</h2>
            </>
      )}
          </div>
  </>
)};

      export default App;